from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId
from app.db import shifts, employees, departments,get_db
from app.utils.helpers import serialize, serialize_list
from app.utils.time_utils import now_ist


def _oid(s):
    try:
        return ObjectId(s)
    except (InvalidId, TypeError):
        return None


def _now():
    return now_ist()


def _shift_change_col():
    return get_db()["shift_change_requests"]


# ============================================
# DEFAULT SHIFTS (seeded on first load)
# ============================================
DEFAULT_SHIFTS = [
    {"name": "General Shift", "start_time": "09:30", "end_time": "17:30", "grace_period_minutes": 15},
    {"name": "Morning Shift", "start_time": "06:00", "end_time": "14:00", "grace_period_minutes": 15},
    {"name": "Evening Shift", "start_time": "14:00", "end_time": "22:00", "grace_period_minutes": 15},
    {"name": "Night Shift",   "start_time": "22:00", "end_time": "06:00", "grace_period_minutes": 15},
]


def ensure_default_shifts():
    """Seed default shifts if collection is empty."""
    try:
        if shifts().count_documents({}) == 0:
            docs = []
            for s in DEFAULT_SHIFTS:
                docs.append({
                    **s,
                    "start_time_2": None,  # ✅ Default la split shift illa
                    "end_time_2": None,    # ✅ Default la split shift illa
                    "is_active": True,
                    "created_at": _now(),
                    "updated_at": _now(),
                })
            shifts().insert_many(docs)
            print("[Shifts] Default shifts seeded.")
    except Exception as e:
        print(f"[Shifts] Seed failed: {e}")


def _valid_time(t):
    if not t or ":" not in t:
        return False
    try:
        h, m = t.split(":")
        h, m = int(h), int(m)
        return 0 <= h <= 23 and 0 <= m <= 59
    except Exception:
        return False


# ============================================
# LIST / GET
# ============================================

def list_shifts(active_only=True):
    ensure_default_shifts()
    query = {"is_active": True} if active_only else {}
    docs = list(shifts().find(query).sort("start_time", 1))
    return serialize_list(docs)


def get_shift(shift_id):
    oid = _oid(shift_id)
    if not oid:
        return None
    doc = shifts().find_one({"_id": oid})
    return serialize(doc) if doc else None


# ============================================
# CREATE / UPDATE / DELETE
# ============================================

def create_shift(data):
    name = (data.get("name") or "").strip()
    start_time = (data.get("start_time") or "").strip()
    end_time = (data.get("end_time") or "").strip()
    grace = int(data.get("grace_period_minutes", 15))

    # ✅ Split Shift (Custom Shift ku mattum)
    start_time_2 = (data.get("start_time_2") or "").strip()
    end_time_2 = (data.get("end_time_2") or "").strip()

    if not name:
        raise ValueError("Shift name is required")
    if not _valid_time(start_time) or not _valid_time(end_time):
        raise ValueError("Invalid time format (HH:MM)")
    if start_time == end_time:
        raise ValueError("Start and end time cannot be same")
    if grace < 0 or grace > 120:
        raise ValueError("Grace must be 0-120 minutes")

    # ✅ Split Shift Validation
    if start_time_2 or end_time_2:
        if not _valid_time(start_time_2) or not _valid_time(end_time_2):
            raise ValueError("Invalid 2nd time format (HH:MM)")
        if start_time_2 == end_time_2:
            raise ValueError("Start and end time (2nd) cannot be same")
    else:
        start_time_2 = None
        end_time_2 = None

    if shifts().find_one({"name": name, "is_active": True}):
        raise ValueError("A shift with this name already exists")

    now = _now()
    doc = {
        "name": name,
        "start_time": start_time,
        "end_time": end_time,
        "start_time_2": start_time_2,  # ✅ Save pannum
        "end_time_2": end_time_2,      # ✅ Save pannum
        "grace_period_minutes": grace,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    result = shifts().insert_one(doc)
    return str(result.inserted_id)


def update_shift(shift_id, data):
    oid = _oid(shift_id)
    if not oid:
        raise ValueError("Invalid shift ID")

    existing = shifts().find_one({"_id": oid})
    if not existing:
        raise ValueError("Shift not found")

    update_fields = {"updated_at": _now()}

    if "name" in data:
        name = (data["name"] or "").strip()
        if not name:
            raise ValueError("Shift name is required")
        dup = shifts().find_one({"name": name, "is_active": True, "_id": {"$ne": oid}})
        if dup:
            raise ValueError("A shift with this name already exists")
        update_fields["name"] = name

    if "start_time" in data:
        t = (data["start_time"] or "").strip()
        if not _valid_time(t):
            raise ValueError("Invalid start time")
        update_fields["start_time"] = t

    if "end_time" in data:
        t = (data["end_time"] or "").strip()
        if not _valid_time(t):
            raise ValueError("Invalid end time")
        update_fields["end_time"] = t

    if "grace_period_minutes" in data:
        try:
            g = int(data["grace_period_minutes"])
            if g < 0 or g > 120:
                raise ValueError("Grace must be 0-120")
            update_fields["grace_period_minutes"] = g
        except (ValueError, TypeError):
            raise ValueError("Invalid grace period")

    # ✅ Split Shift Update
    if "start_time_2" in data:
        t2 = (data["start_time_2"] or "").strip()
        if t2:
            if not _valid_time(t2):
                raise ValueError("Invalid start time (2nd)")
            update_fields["start_time_2"] = t2
        else:
            update_fields["start_time_2"] = None

    if "end_time_2" in data:
        t2 = (data["end_time_2"] or "").strip()
        if t2:
            if not _valid_time(t2):
                raise ValueError("Invalid end time (2nd)")
            update_fields["end_time_2"] = t2
        else:
            update_fields["end_time_2"] = None

    r = shifts().update_one({"_id": oid}, {"$set": update_fields})
    return r.modified_count


def delete_shift(shift_id):
    """Soft delete — mark as inactive. Also unassign from employees."""
    oid = _oid(shift_id)
    if not oid:
        raise ValueError("Invalid shift ID")

    existing = shifts().find_one({"_id": oid})
    if not existing:
        raise ValueError("Shift not found")

    # Check if any employee is using this shift
    in_use = employees().count_documents({"shift_id": oid, "status": "ACTIVE"})
    if in_use > 0:
        raise ValueError(
            f"Cannot delete — {in_use} active employee(s) assigned to this shift. "
            "Reassign them first."
        )

    r = shifts().update_one(
        {"_id": oid},
        {"$set": {"is_active": False, "updated_at": _now()}},
    )
    return r.modified_count


# ============================================
# SHIFT CHANGE REQUESTS
# ============================================

def _resolve_employee_info(user):
    user = user or {}
    emp_id = str(user.get("employee_id") or user.get("user_id") or user.get("id") or "")
    emp_doc = None
    oid = _oid(emp_id)
    if oid:
        emp_doc = employees().find_one({"_id": oid})
    if not emp_doc and user.get("email"):
        emp_doc = employees().find_one({"email": user.get("email")})

    first = (emp_doc or user).get("first_name") or ""
    last = (emp_doc or user).get("last_name") or ""
    full_name = f"{first} {last}".strip() or (emp_doc or user).get("name") or "Employee"
    emp_code = (emp_doc or user).get("employee_code") or (emp_doc or user).get("emp_code") or ""
    dept_name = (emp_doc or user).get("department_name") or (emp_doc or user).get("department") or ""

    return {
        "employee_id": str(emp_doc["_id"]) if emp_doc and emp_doc.get("_id") else emp_id,
        "employee_name": full_name,
        "employee_code": emp_code,
        "department_name": dept_name,
    }


def create_shift_change_request(user, data):
    effective_date = (data.get("effective_date") or "").strip()
    requested_shift = (data.get("requested_shift") or "").strip()
    reason = (data.get("reason") or "").strip()

    if not effective_date:
        raise ValueError("Effective date is required")
    if not requested_shift:
        raise ValueError("Requested shift is required")
    if len(reason) < 5:
        raise ValueError("Reason must be at least 5 characters")

    emp_info = _resolve_employee_info(user)
    now = _now()
    doc = {
        **emp_info,
        "effective_date": effective_date,
        "requested_shift": requested_shift,
        "reason": reason,
        "status": "Pending",
        "created_at": now,
        "updated_at": now,
    }
    res = _shift_change_col().insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


def get_my_shift_change_requests(user):
    emp_info = _resolve_employee_info(user)
    query = {}
    if emp_info.get("employee_id"):
        query = {"employee_id": emp_info["employee_id"]}
    elif emp_info.get("employee_name"):
        query = {"employee_name": emp_info["employee_name"]}

    docs = list(_shift_change_col().find(query).sort("created_at", -1))
    return serialize_list(docs)


def list_shift_change_requests(status=None):
    query = {}
    if status and status != "All":
        query["status"] = status
    docs = list(_shift_change_col().find(query).sort("created_at", -1))
    return serialize_list(docs)


def review_shift_change_request(req_id, data, reviewer=None):
    oid = _oid(req_id)
    if not oid:
        raise ValueError("Invalid request ID")

    existing = _shift_change_col().find_one({"_id": oid})
    if not existing:
        raise ValueError("Shift change request not found")

    next_status = (data.get("status") or "").strip()
    if next_status not in ("Approved", "Rejected", "Pending"):
        raise ValueError("Invalid status")

    reviewer_name = ""
    if isinstance(reviewer, dict):
        reviewer_name = f"{reviewer.get('first_name', '')} {reviewer.get('last_name', '')}".strip() or reviewer.get("name") or reviewer.get("email") or ""

    update_fields = {
        "status": next_status,
        "reviewer_name": reviewer_name,
        "reviewed_at": _now(),
        "updated_at": _now(),
    }
    if "manager_note" in data:
        update_fields["manager_note"] = (data.get("manager_note") or "").strip()

    _shift_change_col().update_one({"_id": oid}, {"$set": update_fields})
    updated = _shift_change_col().find_one({"_id": oid})
    return serialize(updated)

# ============================================
# OTHER REQUESTS
# ============================================

def _other_request_col():
    return get_db()["other_requests"]


def create_other_request(user, data):
    subject = (data.get("subject") or "").strip()
    details = (data.get("details") or "").strip()

    if not subject:
        raise ValueError("Subject is required")
    if len(details) < 5:
        raise ValueError("Details must be at least 5 characters")

    emp_info = _resolve_employee_info(user)
    now = _now()
    doc = {
        **emp_info,
        "subject": subject,
        "details": details,
        "status": "Pending",
        "created_at": now,
        "updated_at": now,
    }
    res = _other_request_col().insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize(doc)


def get_my_other_requests(user):
    emp_info = _resolve_employee_info(user)
    query = {}
    if emp_info.get("employee_id"):
        query = {"employee_id": emp_info["employee_id"]}
    elif emp_info.get("employee_name"):
        query = {"employee_name": emp_info["employee_name"]}

    docs = list(_other_request_col().find(query).sort("created_at", -1))
    return serialize_list(docs)


def list_other_requests(status=None):
    query = {}
    if status and status != "All":
        query["status"] = status
    docs = list(_other_request_col().find(query).sort("created_at", -1))
    return serialize_list(docs)


def review_other_request(req_id, data, reviewer=None):
    oid = _oid(req_id)
    if not oid:
        raise ValueError("Invalid request ID")

    existing = _other_request_col().find_one({"_id": oid})
    if not existing:
        raise ValueError("Other request not found")

    next_status = (data.get("status") or "").strip()
    if next_status not in ("Approved", "Rejected", "Pending"):
        raise ValueError("Invalid status")

    reviewer_name = ""
    if isinstance(reviewer, dict):
        reviewer_name = (
            f"{reviewer.get('first_name', '')} {reviewer.get('last_name', '')}".strip()
            or reviewer.get("name")
            or reviewer.get("email")
            or ""
        )

    update_fields = {
        "status": next_status,
        "reviewer_name": reviewer_name,
        "reviewed_at": _now(),
        "updated_at": _now(),
    }
    if "manager_note" in data:
        update_fields["manager_note"] = (data.get("manager_note") or "").strip()

    _other_request_col().update_one({"_id": oid}, {"$set": update_fields})
    updated = _other_request_col().find_one({"_id": oid})
    return serialize(updated)

# ============================================
# PUNCH IN/OUT (MISSED PUNCH) REQUESTS
# ============================================

def _punch_request_col():
    return get_db()["punch_requests"]


def _resolve_employee_info(user):
    user = user or {}
    emp_id = user.get("employee_id")
    emp_doc = None
    if emp_id:
        oid = _oid(emp_id)
        if oid:
            emp_doc = employees().find_one({"_id": oid})
    if not emp_doc and user.get("user_id"):
        u_oid = _oid(user.get("user_id"))
        if u_oid:
            emp_doc = employees().find_one({"user_id": u_oid}) or employees().find_one({"user_id": str(user.get("user_id"))})

    dept_name = ""
    if emp_doc and emp_doc.get("department_id"):
        d_oid = _oid(emp_doc.get("department_id"))
        if d_oid:
            dept = departments().find_one({"_id": d_oid})
            if dept:
                dept_name = dept.get("name") or ""

    full_name = ""
    if emp_doc:
        full_name = f"{emp_doc.get('first_name', '')} {emp_doc.get('last_name', '')}".strip()
    if not full_name:
        full_name = (
            f"{user.get('first_name', '')} {user.get('last_name', '')}".strip()
            or user.get("name")
            or user.get("email")
            or "Employee"
        )

    return {
        "employee_id": str(emp_doc["_id"]) if emp_doc else (str(emp_id) if emp_id else ""),
        "employee_name": full_name,
        "employee_code": (emp_doc.get("employee_code") if emp_doc else user.get("employee_code")) or "",
        "department_name": dept_name or user.get("department_name") or "",
    }


def create_punch_request(user, data):
    target_date = (data.get("date") or "").strip()
    punch_type = (data.get("punch_type") or "CHECK_OUT").strip().upper()
    requested_time = (data.get("requested_time") or "").strip()
    requested_check_in = (data.get("requested_check_in") or "").strip()
    requested_check_out = (data.get("requested_check_out") or "").strip()
    reason = (data.get("reason") or "").strip()

    if not target_date:
        raise ValueError("Date is required (YYYY-MM-DD)")
    if punch_type not in ("CHECK_IN", "CHECK_OUT", "BOTH"):
        raise ValueError("Invalid punch type")
    if punch_type == "BOTH":
        if not requested_check_in or not requested_check_out:
            raise ValueError("Both Check-In and Check-Out times are required")
    else:
        if not requested_time:
            raise ValueError("Requested time is required")
    if len(reason) < 5:
        raise ValueError("Reason must be at least 5 characters")

    emp_info = _resolve_employee_info(user)
    now = _now()

    doc = {
        **emp_info,
        "date": target_date,
        "punch_type": punch_type,
        "requested_time": requested_time,
        "requested_check_in": requested_check_in or (requested_time if punch_type == "CHECK_IN" else ""),
        "requested_check_out": requested_check_out or (requested_time if punch_type == "CHECK_OUT" else ""),
        "reason": reason,
        "status": "Pending",
        "created_at": now,
        "updated_at": now,
    }
    res = _punch_request_col().insert_one(doc)
    doc["_id"] = res.inserted_id

    try:
        notify_all_managers(
            title="Missed Punch Request",
            message=f"{emp_info['employee_name']} requested {punch_type.replace('_', ' ').title()} regularization for {target_date}.",
            notif_type="PUNCH_REQUEST",
            link="/manager/requests",
            related_id=res.inserted_id,
        )
    except Exception:
        pass

    return serialize(doc)


def get_my_punch_requests(user):
    emp_info = _resolve_employee_info(user)
    query = {}
    if emp_info.get("employee_id"):
        query = {"employee_id": emp_info["employee_id"]}
    elif emp_info.get("employee_name"):
        query = {"employee_name": emp_info["employee_name"]}

    docs = list(_punch_request_col().find(query).sort("created_at", -1))
    return serialize_list(docs)


def list_punch_requests(status=None):
    query = {}
    if status and status != "All":
        query["status"] = status
    docs = list(_punch_request_col().find(query).sort("created_at", -1))
    return serialize_list(docs)


def review_punch_request(req_id, data, reviewer=None):
    from app.services import attendance_service as att_svc

    oid = _oid(req_id)
    if not oid:
        raise ValueError("Invalid request ID")

    existing = _punch_request_col().find_one({"_id": oid})
    if not existing:
        raise ValueError("Punch request not found")

    next_status = (data.get("status") or "").strip()
    if next_status not in ("Approved", "Rejected"):
        raise ValueError("Invalid status")

    reviewer_name = ""
    if isinstance(reviewer, dict):
        reviewer_name = (
            f"{reviewer.get('first_name', '')} {reviewer.get('last_name', '')}".strip()
            or reviewer.get("name")
            or reviewer.get("email")
            or "Manager"
        )

    manager_note = (data.get("manager_note") or "").strip()
    now = _now()

    update_fields = {
        "status": next_status,
        "reviewer_name": reviewer_name,
        "manager_note": manager_note,
        "reviewed_at": now,
        "updated_at": now,
    }

    # On Approve: update attendance record & recalculate working_hours
    if next_status == "Approved":
        emp_id = existing.get("employee_id")
        target_date = existing.get("date")
        punch_type = (existing.get("punch_type") or "CHECK_OUT").upper()

        edit_payload = {
            "date": target_date,
            "notes": manager_note or f"Approved punch request: {existing.get('reason', '')}",
        }

        final_cin = (data.get("check_in") or existing.get("requested_check_in") or "").strip()
        final_cout = (data.get("check_out") or existing.get("requested_check_out") or "").strip()
        single_time = (data.get("time") or existing.get("requested_time") or "").strip()

        if punch_type == "CHECK_IN":
            val = final_cin or single_time
            if val:
                edit_payload["check_in"] = val
        elif punch_type == "CHECK_OUT":
            val = final_cout or single_time
            if val:
                edit_payload["check_out"] = val
        elif punch_type == "BOTH":
            if final_cin:
                edit_payload["check_in"] = final_cin
            if final_cout:
                edit_payload["check_out"] = final_cout

        if emp_id and target_date and ("check_in" in edit_payload or "check_out" in edit_payload):
            updated_att = att_svc.manual_edit_attendance(emp_id, edit_payload, editor=reviewer)
            update_fields["recalculated_hours"] = updated_att.get("working_hours", 0)

    _punch_request_col().update_one({"_id": oid}, {"$set": update_fields})
    updated = _punch_request_col().find_one({"_id": oid})
    return serialize(updated)