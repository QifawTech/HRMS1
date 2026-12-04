import math
from datetime import datetime, date, time, timedelta
from bson import ObjectId
from bson.errors import InvalidId
from app.db import attendance, employees, departments, shifts
from app.services.notification_service import notify_all_managers, create_notification
from app.utils.helpers import serialize, serialize_list
from app.utils.time_utils import now_ist


def _oid(s):
    try:
        return ObjectId(s)
    except (InvalidId, TypeError):
        return None


def _now():
    return now_ist()


def _fmt_dt(dt):
    if not dt:
        return None
    if isinstance(dt, str):
        return dt
    if hasattr(dt, "isoformat"):
        return dt.isoformat()
    return str(dt)


def _haversine_meters(lat1, lon1, lat2, lon2):
    """Calculate distance in meters between two GPS coordinates."""
    r = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * (math.sin(d_lambda / 2.0) ** 2)
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return r * c


def _validate_office_geofence(work_mode, latitude=None, longitude=None):
    """
    Enforce office geo-fencing radius for OFFICE work_mode employees.
    Skips check for WFH or ACCIDENTAL_WFH.
    """
    if (work_mode or "").upper() != "OFFICE":
        return

    try:
        from app.services.settings_service import get_settings
        s = get_settings() or {}
    except Exception:
        s = {}

    allowed_radius = float(s.get("allowed_radius_meters") or 0)
    raw_lat = s.get("company_latitude")
    raw_lon = s.get("company_longitude")

    if allowed_radius <= 0 or raw_lat in (None, "") or raw_lon in (None, ""):
        return

    try:
        office_lat = float(raw_lat)
        office_lon = float(raw_lon)
    except (ValueError, TypeError):
        return

    if latitude is None or longitude is None or latitude == "" or longitude == "":
        raise ValueError(
            "Location permission/coordinates required for Office check-in. Please enable GPS/location and try again."
        )

    try:
        emp_lat = float(latitude)
        emp_lon = float(longitude)
    except (ValueError, TypeError):
        raise ValueError("Invalid location coordinates received.")

    if not (-90.0 <= emp_lat <= 90.0 and -180.0 <= emp_lon <= 180.0):
        raise ValueError("Location coordinates out of valid range.")

    distance_m = _haversine_meters(office_lat, office_lon, emp_lat, emp_lon)
    if distance_m > allowed_radius:
        raise ValueError(
            f"You are outside the allowed office radius ({int(round(distance_m))}m away; allowed {int(round(allowed_radius))}m). Switch to WFH or move closer to office."
        )


def _get_employee_work_mode(employee_id):
    try:
        oid = _oid(employee_id)
        if oid:
            emp = employees().find_one(
                {"_id": oid},
                {"work_mode": 1, "employment_type": 1},
            )
            if emp:
                wm = (emp.get("work_mode") or "").upper()
                if wm in ("WFH", "OFFICE"):
                    return wm
                if (emp.get("employment_type") or "").upper() == "INTERN":
                    return "WFH"
    except Exception:
        pass
    return "OFFICE"


def _is_accidental_wfh_enabled():
    try:
        from app.services.settings_service import get_settings
        s = get_settings() or {}
        return bool(s.get("allow_wfh_access", False))
    except Exception:
        return False


def _has_approved_wfh(employee_id, date_str):
    try:
        from app.services.wfh_service import has_approved_wfh_on_date
        return bool(has_approved_wfh_on_date(employee_id, date_str))
    except Exception:
        return False


def _resolve_attendance_work_mode(employee_id, target_date=None):
    base_mode = _get_employee_work_mode(employee_id)
    if base_mode == "WFH":
        return "WFH"
    check_date = target_date or _now().date().isoformat()
    if _is_accidental_wfh_enabled() or _has_approved_wfh(employee_id, check_date):
        return "ACCIDENTAL_WFH"
    return "OFFICE"


# ============================================
# Work hours resolver — Shift-aware
# ============================================

def _get_work_hours(employee_id=None):
    if employee_id:
        try:
            oid = _oid(employee_id)
            if oid:
                emp = employees().find_one({"_id": oid}, {"shift_id": 1})
                if emp and emp.get("shift_id"):
                    shift = shifts().find_one({"_id": emp["shift_id"], "is_active": True})
                    if shift:
                        sh, sm = map(int, shift["start_time"].split(":"))
                        eh, em = map(int, shift["end_time"].split(":"))
                        grace = shift.get("grace_period_minutes", 0)
                        return sh, sm, eh, em, grace
        except Exception:
            pass

    try:
        from app.services.settings_service import get_settings
        s = get_settings()
        sh, sm = map(int, s["work_start_time"].split(":"))
        eh, em = map(int, s["work_end_time"].split(":"))
        grace = s.get("grace_period_minutes", 0)
        return sh, sm, eh, em, grace
    except Exception:
        return 9, 30, 17, 30, 15


def _get_shift_details(employee_id):
    """Fetch shift details to check if it's a custom/split shift."""
    try:
        oid = _oid(employee_id)
        if oid:
            emp = employees().find_one({"_id": oid}, {"shift_id": 1})
            if emp and emp.get("shift_id"):
                shift = shifts().find_one({"_id": emp["shift_id"], "is_active": True})
                if shift:
                    is_split = "custom" in shift.get("name", "").lower()
                    return {
                        "is_split": is_split,
                        "start_time_2": shift.get("start_time_2"),
                        "end_time_2": shift.get("end_time_2")
                    }
    except Exception:
        pass
    return {"is_split": False, "start_time_2": None, "end_time_2": None}


WORK_START_HOUR = 9
WORK_START_MINUTE = 30
WORK_END_HOUR = 17
WORK_END_MINUTE = 30
STANDARD_WORK_HOURS = 8.0


def _compute_late(check_in_time, employee_id=None):
    sh, sm, eh, em, grace = _get_work_hours(employee_id)
    work_start = check_in_time.replace(hour=sh, minute=sm, second=0, microsecond=0)
    work_start_with_grace = work_start + timedelta(minutes=grace)

    if check_in_time > work_start_with_grace:
        delta = check_in_time - work_start
        return True, int(delta.total_seconds() // 60)
    return False, 0


def _compute_early(check_out_time, employee_id=None, check_in_date=None, shift_part=1):
    """
    Compute early logout. Only applies if checkout is on the SAME DAY
    as check-in. If forgotten session (checkout on later day), returns (False, 0).
    """
    if check_in_date:
        checkout_date = check_out_time.date().isoformat()
        if checkout_date != check_in_date:
            return False, 0

    if shift_part == 2:
        shift_data = _get_shift_details(employee_id)
        if shift_data["end_time_2"]:
            eh, em = map(int, shift_data["end_time_2"].split(":"))
            work_end = check_out_time.replace(hour=eh, minute=em, second=0, microsecond=0)
            if check_out_time < work_end:
                delta = work_end - check_out_time
                return True, int(delta.total_seconds() // 60)
        return False, 0

    sh, sm, eh, em, grace = _get_work_hours(employee_id)

    if eh < sh or (eh == sh and em < sm):
        if check_out_time.hour < 12:
            work_end = check_out_time.replace(hour=eh, minute=em, second=0, microsecond=0)
        else:
            work_end = (check_out_time + timedelta(days=1)).replace(
                hour=eh, minute=em, second=0, microsecond=0
            )
    else:
        work_end = check_out_time.replace(hour=eh, minute=em, second=0, microsecond=0)

    if check_out_time < work_end:
        delta = work_end - check_out_time
        return True, int(delta.total_seconds() // 60)
    return False, 0


# ============================================
# HELPERS
# ============================================

def _find_open_session(employee_id):
    """Find the oldest open (checked-in but not checked-out) session."""
    oid = _oid(employee_id)
    if not oid:
        return None

    return attendance().find_one(
        {
            "employee_id": {"$in": [oid, str(employee_id)]},
            "check_in": {"$ne": None},
            "check_out": None,
            "auto_closed": {"$ne": True},
        },
        sort=[("date", 1)]
    )


def _find_open_session_2(employee_id):
    """Find today's session that is ready for 2nd shift check-in."""
    oid = _oid(employee_id)
    if not oid:
        return None

    today = _now().date().isoformat()
    return attendance().find_one(
        {
            "employee_id": {"$in": [oid, str(employee_id)]},
            "date": today,
            "check_in": {"$ne": None},
            "check_out": {"$ne": None},
            "check_in_2": None,
            "check_out_2": None,
        }
    )


# ============================================
# EMPLOYEE
# ============================================

def get_today_status(employee_id):
    oid = _oid(employee_id)
    if not oid and not employee_id:
        return None

    today = _now().date().isoformat()
    approved_wfh_today = _has_approved_wfh(employee_id, today)
    id_filter = [oid] if oid else []
    if isinstance(employee_id, str):
        id_filter.append(employee_id)

    today_record = attendance().find_one({"employee_id": {"$in": id_filter}, "date": today})
    open_session = _find_open_session(employee_id)

    open_session_info = None
    if open_session:
        open_session_info = {
            "date": open_session["date"],
            "check_in": _fmt_dt(open_session.get("check_in")),
            "is_overnight": open_session["date"] != today,
            "days_pending": (
                (_now().date() - date.fromisoformat(open_session["date"])).days
                if open_session["date"] != today else 0
            ),
        }

    if not today_record:
        return {
            "date": today,
            "checked_in": False,
            "checked_out": False,
            "check_in": None,
            "check_out": None,
            "check_in_2": None,
            "check_out_2": None,
            "working_hours": 0,
            "status": "NOT_MARKED",
            "approved_wfh_today": approved_wfh_today,
            "is_late": False,
            "late_minutes": 0,
            "is_early_logout": False,
            "early_minutes": 0,
            "early_logout_reason": None,
            "open_session": open_session_info,
            "has_open_session": bool(open_session_info),
        }

    return {
        "date": today,
        "checked_in": bool(today_record.get("check_in")),
        "checked_out": bool(today_record.get("check_out")),
        "check_in": _fmt_dt(today_record.get("check_in")),
        "check_out": _fmt_dt(today_record.get("check_out")),
        "check_in_2": _fmt_dt(today_record.get("check_in_2")),
        "check_out_2": _fmt_dt(today_record.get("check_out_2")),
        "working_hours": today_record.get("working_hours", 0),
        "status": today_record.get("status", "PRESENT"),
        "approved_wfh_today": approved_wfh_today,
        "record_id": str(today_record["_id"]),
        "is_late": today_record.get("is_late", False),
        "late_minutes": today_record.get("late_minutes", 0),
        "is_early_logout": today_record.get("is_early_logout", False),
        "early_minutes": today_record.get("early_minutes", 0),
        "early_logout_reason": today_record.get("early_logout_reason"),
        "open_session": open_session_info,
        "has_open_session": bool(open_session_info),
    }


def check_in(employee_id, is_second_shift=False, latitude=None, longitude=None):
    oid = _oid(employee_id)
    if not oid:
        raise ValueError("Invalid employee ID")

    today = _now().date().isoformat()
    now = _now()
    work_mode = _resolve_attendance_work_mode(employee_id, today)

    # Enforce geo-fence radius for OFFICE check-in
    _validate_office_geofence(work_mode, latitude=latitude, longitude=longitude)

    if is_second_shift:
        record = _find_open_session_2(employee_id)
        if not record:
            raise ValueError("Cannot check-in for 2nd shift right now.")

        attendance().update_one(
            {"_id": record["_id"]},
            {"$set": {"check_in_2": now, "work_mode": work_mode, "updated_at": now}}
        )
        return {
            "record_id": str(record["_id"]),
            "is_late": False,
            "late_minutes": 0,
            "work_mode": work_mode,
            "shift": 2
        }

    # Normal 1st shift logic
    open_session = _find_open_session(employee_id)
    if open_session:
        if open_session["date"] == today:
            raise ValueError("Already checked in today")
        else:
            raise ValueError(f"OPEN_SESSION|{open_session['date']}")

    is_late, late_minutes = _compute_late(now, employee_id)

    result = attendance().insert_one({
        "employee_id": oid,
        "date": today,
        "check_in": now,
        "check_out": None,
        "check_in_2": None,
        "check_out_2": None,
        "working_hours": 0,
        "status": "PRESENT",
        "work_mode": work_mode,
        "is_late": is_late,
        "late_minutes": late_minutes,
        "is_early_logout": False,
        "early_minutes": 0,
        "early_logout_reason": None,
        "early_logout_submitted_at": None,
        "notes": "",
        "created_at": now,
        "updated_at": now,
    })

    if is_late:
        emp = employees().find_one({"_id": oid})
        emp_name = f"{emp.get('first_name', '')} {emp.get('last_name', '')}".strip() if emp else "Employee"

        hrs = late_minutes // 60
        mins = late_minutes % 60
        if hrs > 0 and mins > 0:
            late_str = f"{hrs}h {mins}m"
        elif hrs > 0:
            late_str = f"{hrs}h"
        else:
            late_str = f"{mins} min"

        notify_all_managers(
            title="Late Check-In",
            message=f"{emp_name} checked in late by {late_str}",
            notif_type="LATE_CHECK_IN",
            link="/manager/attendance",
            related_id=result.inserted_id,
        )

    return {
        "record_id": str(result.inserted_id),
        "is_late": is_late,
        "late_minutes": late_minutes,
        "work_mode": work_mode,
        "shift": 1
    }


def check_out(employee_id, early_reason=None, is_second_shift=False):
    oid = _oid(employee_id)
    if not oid:
        raise ValueError("Invalid employee ID")

    now = _now()
    today = _now().date().isoformat()

    # 2nd Shift Check-out Logic
    if is_second_shift:
        record = attendance().find_one({
            "employee_id": {"$in": [oid, str(employee_id)]},
            "date": today,
            "check_in_2": {"$ne": None},
            "check_out_2": None
        })
        if not record:
            raise ValueError("No active 2nd shift session found. Please check-in first.")

        check_in_2_time = record["check_in_2"]
        delta2 = now - check_in_2_time
        hours_2 = round(delta2.total_seconds() / 3600, 2)

        total_hours = round(record.get("working_hours", 0) + hours_2, 2)

        update_data = {
            "check_out_2": now,
            "working_hours": total_hours,
            "status": "PRESENT" if total_hours >= 4 else "HALF_DAY",
            "updated_at": now,
        }

        attendance().update_one({"_id": record["_id"]}, {"$set": update_data})

        is_early_2, early_minutes_2 = _compute_early(now, employee_id, record["date"], shift_part=2)
        if is_early_2:
            emp = employees().find_one({"_id": oid})
            emp_name = f"{emp.get('first_name', '')} {emp.get('last_name', '')}".strip() if emp else "Employee"
            notify_all_managers(
                title="Early Logout (Shift 2)",
                message=f"{emp_name} logged out early from Shift 2.",
                notif_type="EARLY_LOGOUT_2",
                link="/manager/attendance",
                related_id=record["_id"],
            )

        return {
            "working_hours": total_hours,
            "status": update_data["status"],
            "is_early": is_early_2,
            "early_minutes": early_minutes_2,
            "is_forgotten": False,
            "session_date": today,
            "shift": 2
        }

    # Normal 1st Shift Check-out
    record = _find_open_session(employee_id)
    if not record:
        raise ValueError("Please check-in first")

    is_forgotten = record["date"] != today
    check_in_time = record["check_in"]
    delta = now - check_in_time
    working_hours_1 = round(delta.total_seconds() / 3600, 2)

    if is_forgotten:
        is_early, early_minutes = False, 0
    else:
        is_early, early_minutes = _compute_early(now, employee_id, record["date"], shift_part=1)

    if is_early and not (early_reason or "").strip():
        raise ValueError(f"Early logout ({early_minutes} mins). Reason required.")

    status = "PRESENT"
    if working_hours_1 < 4:
        status = "HALF_DAY"

    update_data = {
        "check_out": now,
        "working_hours": working_hours_1,
        "status": status,
        "is_early_logout": is_early,
        "early_minutes": early_minutes,
        "updated_at": now,
    }

    if is_early:
        update_data["early_logout_reason"] = early_reason.strip()
        update_data["early_logout_submitted_at"] = now

    if is_forgotten:
        update_data["forgotten_logout"] = True
        update_data["forgotten_logout_resolved_at"] = now

    attendance().update_one({"_id": record["_id"]}, {"$set": update_data})

    emp = employees().find_one({"_id": oid})
    emp_name = f"{emp.get('first_name', '')} {emp.get('last_name', '')}".strip() if emp else "Employee"

    if is_early:
        hrs = early_minutes // 60
        mins = early_minutes % 60
        if hrs > 0 and mins > 0:
            early_str = f"{hrs}h {mins}m"
        elif hrs > 0:
            early_str = f"{hrs}h"
        else:
            early_str = f"{mins} min"

        reason_text = f" Reason: {early_reason}" if early_reason else ""

        notify_all_managers(
            title="Early Logout",
            message=f"{emp_name} logged out early by {early_str}.{reason_text}",
            notif_type="EARLY_LOGOUT",
            link="/manager/attendance",
            related_id=record["_id"],
        )

    if is_forgotten:
        notify_all_managers(
            title="Forgotten Logout Resolved",
            message=f"{emp_name} forgot to logout on {record['date']}. "
                    f"Total working time: {working_hours_1}h.",
            notif_type="FORGOTTEN_LOGOUT_RESOLVED",
            link="/manager/attendance",
            related_id=record["_id"],
        )

    return {
        "working_hours": working_hours_1,
        "status": status,
        "is_early": is_early,
        "early_minutes": early_minutes,
        "is_forgotten": is_forgotten,
        "session_date": record["date"],
        "shift": 1
    }


def get_employee_attendance(employee_id, days=30):
    oid = _oid(employee_id)
    if not oid and not employee_id:
        return []

    cutoff = (_now().date() - timedelta(days=days)).isoformat()
    id_filter = [oid] if oid else []
    if isinstance(employee_id, str):
        id_filter.append(employee_id)

    records = list(
        attendance()
        .find({"employee_id": {"$in": id_filter}, "date": {"$gte": cutoff}})
        .sort("date", -1)
    )
    return serialize_list(records)


# ============================================
# MANAGER
# ============================================

def get_attendance_by_date(target_date=None, department_id=None, search=None):
    if not target_date:
        target_date = _now().date().isoformat()

    emp_query = {"status": "ACTIVE"}

    from app.db import users
    admin_users = list(users().find(
        {"role": {"$in": ["MANAGER", "ADMIN", "SUPER_ADMIN"]}},
        {"_id": 1},
    ))
    if admin_users:
        admin_user_ids = [u["_id"] for u in admin_users]
        emp_query["user_id"] = {"$nin": admin_user_ids}

    if department_id:
        dept_oid = _oid(department_id)
        if dept_oid:
            emp_query["department_id"] = dept_oid

    if search:
        emp_query["$or"] = [
            {"first_name": {"$regex": search, "$options": "i"}},
            {"last_name": {"$regex": search, "$options": "i"}},
            {"employee_code": {"$regex": search, "$options": "i"}},
        ]

    employees_list = list(employees().find(emp_query))

    att_records = list(
        attendance().find({
            "$or": [
                {"date": target_date},
                {"date": {"$regex": f"^{target_date}"}}
            ]
        }).sort("created_at", 1)
    )

    att_map = {}
    for a in att_records:
        eid = a.get("employee_id")
        if eid:
            att_map[str(eid)] = a

    result = []
    for emp in employees_list:
        emp_id = str(emp["_id"])
        att = att_map.get(emp_id)

        dept_name = None
        if emp.get("department_id"):
            d = departments().find_one({"_id": emp["department_id"]})
            dept_name = d["name"] if d else None

        shift_name = None
        shift_start = None
        shift_end = None
        if emp.get("shift_id"):
            sh = shifts().find_one({"_id": emp["shift_id"]})
            if sh:
                shift_name = sh.get("name")
                shift_start = sh.get("start_time")
                shift_end = sh.get("end_time")

        if not shift_start or not shift_end:
            sh_h, sh_m, eh_h, eh_m, _ = _get_work_hours(emp_id)
            shift_start = f"{sh_h:02d}:{sh_m:02d}"
            shift_end = f"{eh_h:02d}:{eh_m:02d}"

        is_working = False
        if att:
            if att.get("check_in") and not att.get("check_out"):
                is_working = True
            elif att.get("check_in_2") and not att.get("check_out_2"):
                is_working = True

        w_hours = float(att.get("working_hours", 0) or 0) if att else 0.0
        if is_working and att:
            try:
                active_cin = att.get("check_in_2") or att.get("check_in")
                if active_cin:
                    if isinstance(active_cin, str):
                        active_cin = datetime.fromisoformat(active_cin)
                    elapsed = (_now() - active_cin).total_seconds() / 3600.0
                    if att.get("check_in_2"):
                        w_hours = round(float(att.get("working_hours", 0) or 0) + max(0, elapsed), 2)
                    else:
                        w_hours = round(max(0, elapsed), 2)
            except Exception:
                pass

        if is_working:
            status = "WORKING"
        elif att and (att.get("check_out") or att.get("check_out_2")):
            status = "PRESENT"
        elif att and att.get("check_in"):
            status = att.get("status", "PRESENT")
        else:
            status = "ABSENT"

        row = {
            "employee_id": emp_id,
            "employee_name": f"{emp.get('first_name', '')} {emp.get('last_name', '')}".strip() or "Employee",
            "employee_code": emp.get("employee_code") or "—",
            "department_name": dept_name,
            "shift_name": shift_name or "Default Shift",
            "shift_start": shift_start,
            "shift_end": shift_end,
            "work_mode": (att.get("work_mode") if att and att.get("work_mode") else (emp.get("work_mode") or "OFFICE")),
            "date": target_date,
            "check_in": _fmt_dt(att["check_in"]) if att and att.get("check_in") else None,
            "check_out": _fmt_dt(att["check_out"]) if att and att.get("check_out") else None,
            "check_in_2": _fmt_dt(att["check_in_2"]) if att and att.get("check_in_2") else None,
            "check_out_2": _fmt_dt(att["check_out_2"]) if att and att.get("check_out_2") else None,
            "working_hours": round(w_hours, 2),
            "is_late": bool(att.get("is_late", False)) if att else False,
            "late_minutes": att.get("late_minutes", 0) if att else 0,
            "is_early_logout": bool(att.get("is_early_logout", False)) if att else False,
            "early_minutes": att.get("early_minutes", 0) if att else 0,
            "early_logout_reason": att.get("early_logout_reason") if att else None,
            "forgotten_logout": bool(att.get("forgotten_logout", False)) if att else False,
            "status": status,
        }
        result.append(row)

    order = {"WORKING": 0, "PRESENT": 1, "ABSENT": 2}
    result.sort(key=lambda r: (order.get(r["status"], 3), r["employee_name"]))

    summary = {
        "date": target_date,
        "total": len(result),
        "present": sum(1 for r in result if r["status"] == "PRESENT"),
        "working": sum(1 for r in result if r["status"] == "WORKING"),
        "absent": sum(1 for r in result if r["status"] == "ABSENT"),
        "late": sum(1 for r in result if r["is_late"]),
        "early_logout": sum(1 for r in result if r["is_early_logout"]),
        "total_hours": round(sum(r["working_hours"] for r in result), 2),
    }

    return {"records": result, "summary": summary}


def get_recent_days(days=3, department_id=None):
    result = []
    today = _now().date()
    for i in range(days):
        d = (today - timedelta(days=i)).isoformat()
        data = get_attendance_by_date(d, department_id)
        result.append(data["summary"])
    return result


# ============================================
# Monthly summary + Employee report
# ============================================

def get_monthly_summary(employee_id, year=None, month=None):
    from calendar import monthrange

    oid = _oid(employee_id)
    if not oid and not employee_id:
        return None

    today = _now().date()
    if year is None:
        year = today.year
    if month is None:
        month = today.month

    first_day = date(year, month, 1)
    last_day_num = monthrange(year, month)[1]
    last_day = date(year, month, last_day_num)

    start_str = first_day.isoformat()
    end_str = last_day.isoformat()

    id_filter = []
    if oid:
        id_filter.append(oid)
    if employee_id and str(employee_id) not in [str(x) for x in id_filter]:
        id_filter.append(str(employee_id))

    records = list(attendance().find({
        "employee_id": {"$in": id_filter},
        "date": {"$gte": start_str, "$lte": end_str},
    }).sort("date", 1))

    total_late = 0
    total_early = 0
    total_hours = 0.0
    present_dates = set()

    for r in records:
        has_checkin = bool(r.get("check_in") or r.get("status") in ["PRESENT", "WORKING"])
        if has_checkin:
            present_dates.add(r.get("date"))
            total_hours += float(r.get("working_hours", 0) or 0)
        if has_checkin and r.get("is_late"):
            total_late += 1
        if has_checkin and (r.get("check_out") or r.get("check_out_2")) and r.get("is_early_logout"):
            total_early += 1

    total_present = len(present_dates)
    total_working_days = total_present

    weekday_count = 0
    d = first_day
    end_count = min(last_day, today) if (year == today.year and month == today.month) else last_day

    while d <= end_count:
        if d.weekday() < 5:
            weekday_count += 1
        d += timedelta(days=1)

    absent = max(0, weekday_count - total_present)

    return {
        "year": year,
        "month": month,
        "month_name": first_day.strftime("%B"),
        "present_days": total_present,
        "late_days": total_late,
        "early_logout_days": total_early,
        "absent_days": absent,
        "total_hours": round(total_hours, 2),
        "working_days": total_working_days,
        "total_days_in_month": last_day_num,
        "weekdays_in_month": weekday_count,
        "days_elapsed": end_count.day if hasattr(end_count, "day") else last_day_num,
    }


def get_employee_monthly_report(employee_id, year=None, month=None):
    oid = _oid(employee_id)
    if not oid and not employee_id:
        return None

    today = _now().date()
    if year is None:
        year = today.year
    if month is None:
        month = today.month

    from calendar import monthrange
    first_day = date(year, month, 1)
    last_day_num = monthrange(year, month)[1]

    start_str = first_day.isoformat()
    end_str = date(year, month, last_day_num).isoformat()

    id_filter = []
    if oid:
        id_filter.append(oid)
    if employee_id and str(employee_id) not in [str(x) for x in id_filter]:
        id_filter.append(str(employee_id))

    records = list(
        attendance()
        .find({
            "employee_id": {"$in": id_filter},
            "date": {"$gte": start_str, "$lte": end_str},
        })
        .sort("date", -1)
    )

    result_records = []
    for r in records:
        result_records.append({
            "_id": str(r["_id"]),
            "date": r.get("date"),
            "check_in": _fmt_dt(r.get("check_in")),
            "check_out": _fmt_dt(r.get("check_out")),
            "check_in_2": _fmt_dt(r.get("check_in_2")),
            "check_out_2": _fmt_dt(r.get("check_out_2")),
            "working_hours": round(float(r.get("working_hours", 0) or 0), 2),
            "status": r.get("status", "PRESENT"),
            "work_mode": (r.get("work_mode") or "OFFICE").upper(),
            "is_late": bool(r.get("is_late", False)),
            "late_minutes": r.get("late_minutes", 0) or 0,
            "is_early_logout": bool(r.get("is_early_logout", False)),
            "early_minutes": r.get("early_minutes", 0) or 0,
            "early_logout_reason": r.get("early_logout_reason"),
            "forgotten_logout": bool(r.get("forgotten_logout", False)),
        })

    summary = get_monthly_summary(employee_id, year, month)

    return {
        "records": result_records,
        "summary": summary,
    }


def get_employee_accidental_wfh(employee_id):
    oid = _oid(employee_id)
    if not oid and not employee_id:
        return {"records": [], "total": 0}

    id_filter = []
    if oid:
        id_filter.append(oid)
    if employee_id and str(employee_id) not in [str(x) for x in id_filter]:
        id_filter.append(str(employee_id))

    records = list(
        attendance()
        .find({
            "employee_id": {"$in": id_filter},
            "work_mode": "ACCIDENTAL_WFH",
        })
        .sort("date", -1)
    )

    result_records = []
    for r in records:
        result_records.append({
            "_id": str(r["_id"]),
            "date": r.get("date"),
            "check_in": _fmt_dt(r.get("check_in")),
            "check_out": _fmt_dt(r.get("check_out")),
            "check_in_2": _fmt_dt(r.get("check_in_2")),
            "check_out_2": _fmt_dt(r.get("check_out_2")),
            "working_hours": round(float(r.get("working_hours", 0) or 0), 2),
            "status": r.get("status", "PRESENT"),
            "work_mode": (r.get("work_mode") or "OFFICE").upper(),
            "is_late": bool(r.get("is_late", False)),
            "late_minutes": r.get("late_minutes", 0) or 0,
            "is_early_logout": bool(r.get("is_early_logout", False)),
            "early_minutes": r.get("early_minutes", 0) or 0,
            "early_logout_reason": r.get("early_logout_reason"),
            "forgotten_logout": bool(r.get("forgotten_logout", False)),
        })

    return {
        "records": result_records,
        "total": len(result_records),
    }


# ============================================
# MANAGER MANUAL EDIT (Auto Recalculate Hours)
# ============================================

def _parse_time_on_date(date_str, time_val, tzinfo=None):
    """Parse 'HH:MM', 'HH:MM:SS', or ISO string onto target date_str."""
    if not time_val:
        return None
    val = str(time_val).strip()
    if not val:
        return None

    if "T" in val:
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
        if tzinfo and dt.tzinfo is None:
            dt = dt.replace(tzinfo=tzinfo)
        return dt

    parts = val.split(":")
    if len(parts) < 2:
        raise ValueError(f"Invalid time format: {val}. Use HH:MM")
    h, m = int(parts[0]), int(parts[1])
    s = int(parts[2]) if len(parts) > 2 else 0
    d = date.fromisoformat(date_str)
    dt = datetime(d.year, d.month, d.day, h, m, s)
    if tzinfo is not None:
        dt = dt.replace(tzinfo=tzinfo)
    return dt


def manual_edit_attendance(employee_id, data, editor=None):
    """
    Manager edits an employee's Check-In / Check-Out time for a specific date.
    Automatically recalculates working_hours, late/early flags, and status.
    """
    oid = _oid(employee_id)
    if not oid:
        raise ValueError("Invalid employee ID")

    target_date = (data.get("date") or "").strip()
    if not target_date:
        raise ValueError("Date is required (YYYY-MM-DD)")

    now = _now()
    tzinfo = now.tzinfo

    id_filter = [oid, str(employee_id)]
    existing = attendance().find_one({
        "employee_id": {"$in": id_filter},
        "date": target_date,
    })

    if "check_in" in data:
        cin = _parse_time_on_date(target_date, data.get("check_in"), tzinfo)
    else:
        cin = existing.get("check_in") if existing else None

    if "check_out" in data:
        cout = _parse_time_on_date(target_date, data.get("check_out"), tzinfo)
    else:
        cout = existing.get("check_out") if existing else None

    if "check_in_2" in data:
        cin2 = _parse_time_on_date(target_date, data.get("check_in_2"), tzinfo)
    else:
        cin2 = existing.get("check_in_2") if existing else None

    if "check_out_2" in data:
        cout2 = _parse_time_on_date(target_date, data.get("check_out_2"), tzinfo)
    else:
        cout2 = existing.get("check_out_2") if existing else None

    def _align_tz(dt_obj):
        if not dt_obj:
            return None
        if isinstance(dt_obj, str):
            dt_obj = datetime.fromisoformat(dt_obj.replace("Z", "+00:00"))
        if tzinfo is not None and dt_obj.tzinfo is None:
            return dt_obj.replace(tzinfo=tzinfo)
        if tzinfo is None and dt_obj.tzinfo is not None:
            return dt_obj.replace(tzinfo=None)
        return dt_obj

    cin = _align_tz(cin)
    cout = _align_tz(cout)
    cin2 = _align_tz(cin2)
    cout2 = _align_tz(cout2)

    if cin and cout and cout < cin:
        cout = cout + timedelta(days=1)
    if cin2 and cout2 and cout2 < cin2:
        cout2 = cout2 + timedelta(days=1)

    hours_1 = round((cout - cin).total_seconds() / 3600.0, 2) if (cin and cout) else 0.0
    hours_2 = round((cout2 - cin2).total_seconds() / 3600.0, 2) if (cin2 and cout2) else 0.0
    total_hours = round(max(0.0, hours_1) + max(0.0, hours_2), 2)

    is_late, late_minutes = _compute_late(cin, employee_id) if cin else (False, 0)
    is_early, early_minutes = (
        _compute_early(cout, employee_id, target_date, shift_part=1)
        if cout else (False, 0)
    )

    if (cin and not cout) or (cin2 and not cout2):
        status = "WORKING"
    elif total_hours >= 4:
        status = "PRESENT"
    elif total_hours > 0:
        status = "HALF_DAY"
    elif cin:
        status = "PRESENT"
    else:
        status = "ABSENT"

    editor_name = ""
    if isinstance(editor, dict):
        editor_name = (
            f"{editor.get('first_name', '')} {editor.get('last_name', '')}".strip()
            or editor.get("name")
            or editor.get("email")
            or "Manager"
        )

    notes = (data.get("notes") or "").strip()

    update_fields = {
        "check_in": cin,
        "check_out": cout,
        "check_in_2": cin2,
        "check_out_2": cout2,
        "working_hours": total_hours,
        "status": status,
        "is_late": is_late,
        "late_minutes": late_minutes,
        "is_early_logout": is_early,
        "early_minutes": early_minutes,
        "forgotten_logout": False,
        "manually_edited": True,
        "edited_by": editor_name,
        "edited_at": now,
        "updated_at": now,
    }
    if notes:
        update_fields["notes"] = notes

    if existing:
        attendance().update_one({"_id": existing["_id"]}, {"$set": update_fields})
        record_id = existing["_id"]
    else:
        work_mode = _resolve_attendance_work_mode(employee_id, target_date)
        doc = {
            "employee_id": oid,
            "date": target_date,
            "work_mode": work_mode,
            "early_logout_reason": None,
            "early_logout_submitted_at": None,
            "notes": notes,
            "created_at": now,
            **update_fields,
        }
        res = attendance().insert_one(doc)
        record_id = res.inserted_id

    try:
        emp = employees().find_one({"_id": oid}, {"user_id": 1})
        if emp and emp.get("user_id"):
            create_notification(
                user_id=emp["user_id"],
                title="Attendance Updated",
                message=f"Your attendance for {target_date} was updated by {editor_name}. Working hours: {total_hours}h.",
                notif_type="ATTENDANCE_EDITED",
                link="/employee/attendance",
                related_id=record_id,
            )
    except Exception:
        pass

    updated_doc = attendance().find_one({"_id": record_id})
    return serialize(updated_doc)