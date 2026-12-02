from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId
from app.db import company_settings, employees, users
import bcrypt
import re
from app.utils.time_utils import now_ist


def _oid(s):
    try:
        return ObjectId(s)
    except (InvalidId, TypeError):
        return None


def _now():
    return now_ist()


DEFAULTS = {
    "company_name": "Employee ERP",
    "company_address": "",
    "company_tagline": "",
    "company_footer": "",
    "company_logo_url": "",
    "signatory_name": "",
    "signatory_title": "Authorized Signatory",
    "work_start_time": "09:30",
    "work_end_time": "17:30",
    "grace_period_minutes": 15,
    "working_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    "basic_percent": 50,
    "hra_percent_of_basic": 40,
    "pf_percent": 12,
    "esi_percent": 0.75,
    "pt_amount": 200,
    "tds_percent": 0,
    "pt_deduction_months": [4, 10],
    "notice_period_days": 15,
    # ✅ NEW: Location Settings
    "company_latitude": 10.794941,
    "company_longitude": 78.680983,
    "allowed_radius_meters": 200,
    "allow_wfh_access": False,
}


def get_settings():
    doc = company_settings().find_one({"_id": "company_config"})
    if not doc:
        doc = {
            "_id": "company_config",
            **DEFAULTS,
            "updated_by": None,
            "updated_at": _now(),
        }
        company_settings().insert_one(doc)

    return {
        "company_name": doc.get("company_name", DEFAULTS["company_name"]),
        "company_address": doc.get("company_address", ""),
        "company_tagline": doc.get("company_tagline", ""),
        "company_footer": doc.get("company_footer", ""),
        "company_logo_url": doc.get("company_logo_url", ""),
        "signatory_name": doc.get("signatory_name", ""),
        "signatory_title": doc.get("signatory_title", "Authorized Signatory"),
        "work_start_time": doc.get("work_start_time", DEFAULTS["work_start_time"]),
        "work_end_time": doc.get("work_end_time", DEFAULTS["work_end_time"]),
        "grace_period_minutes": doc.get("grace_period_minutes", 15),
        "working_days": doc.get("working_days", DEFAULTS["working_days"]),
        "basic_percent": doc.get("basic_percent", 50),
        "hra_percent_of_basic": doc.get("hra_percent_of_basic", 40),
        "pf_percent": doc.get("pf_percent", 12),
        "esi_percent": doc.get("esi_percent", 0.75),
        "pt_amount": doc.get("pt_amount", 200),
        "tds_percent": doc.get("tds_percent", 0),
        "pt_deduction_months": doc.get("pt_deduction_months", [4, 10]),
        "notice_period_days": doc.get("notice_period_days", 15),
        # ✅ NEW: Return Location Settings
        "company_latitude": doc.get("company_latitude", DEFAULTS["company_latitude"]),
        "company_longitude": doc.get("company_longitude", DEFAULTS["company_longitude"]),
        "allowed_radius_meters": doc.get("allowed_radius_meters", DEFAULTS["allowed_radius_meters"]),
        "allow_wfh_access": bool(doc.get("allow_wfh_access", DEFAULTS["allow_wfh_access"])),
    }


def update_settings(data, manager_user_id):
    update_fields = {"updated_at": _now()}

    if "company_name" in data:
        cn = (data["company_name"] or "").strip()
        if not cn:
            raise ValueError("Company name is required")
        update_fields["company_name"] = cn

    for field in [
        "company_address",
        "company_tagline",
        "company_footer",
        "company_logo_url",
        "signatory_name",
        "signatory_title",
    ]:
        if field in data:
            update_fields[field] = (data[field] or "").strip()

    if "work_start_time" in data:
        t = (data["work_start_time"] or "").strip()
        if not _valid_time(t):
            raise ValueError("Invalid work start time (HH:MM)")
        update_fields["work_start_time"] = t

    if "work_end_time" in data:
        t = (data["work_end_time"] or "").strip()
        if not _valid_time(t):
            raise ValueError("Invalid work end time (HH:MM)")
        update_fields["work_end_time"] = t

    if "grace_period_minutes" in data:
        try:
            g = int(data["grace_period_minutes"])
            if g < 0 or g > 60:
                raise ValueError("Grace must be 0-60")
            update_fields["grace_period_minutes"] = g
        except (ValueError, TypeError):
            raise ValueError("Invalid grace period")

    if "working_days" in data:
        wd = data["working_days"]
        if not isinstance(wd, list):
            raise ValueError("Working days must be a list")
        update_fields["working_days"] = wd

    # Payroll numeric fields
    numeric_fields = {
        "basic_percent": (0, 100),
        "hra_percent_of_basic": (0, 100),
        "pf_percent": (0, 50),
        "esi_percent": (0, 10),
        "pt_amount": (0, 10000),
        "tds_percent": (0, 50),
    }
    for field, (min_v, max_v) in numeric_fields.items():
        if field in data:
            try:
                v = float(data[field])
                if v < min_v or v > max_v:
                    raise ValueError(f"{field} must be between {min_v} and {max_v}")
                update_fields[field] = v
            except (ValueError, TypeError):
                raise ValueError(f"Invalid value for {field}")

    # PT deduction months
    if "pt_deduction_months" in data:
        months = data["pt_deduction_months"]
        if not isinstance(months, list):
            raise ValueError("PT deduction months must be a list")
        cleaned = []
        for m in months:
            try:
                mi = int(m)
                if mi < 1 or mi > 12:
                    raise ValueError("Each month must be 1-12")
                cleaned.append(mi)
            except (ValueError, TypeError):
                raise ValueError("Invalid month value")
        if not cleaned:
            raise ValueError("At least one PT deduction month is required")
        update_fields["pt_deduction_months"] = sorted(set(cleaned))

    # Notice Period (Days) — 1 to 180
    if "notice_period_days" in data:
        try:
            v = int(data["notice_period_days"])
            if v < 1 or v > 180:
                raise ValueError("Notice period must be between 1 and 180 days")
            update_fields["notice_period_days"] = v
        except (ValueError, TypeError):
            raise ValueError("Invalid notice period value")

    # ✅ NEW: Location Settings Validation & Save
    if "company_latitude" in data:
        try:
            lat = float(data["company_latitude"])
            if lat < -90 or lat > 90:
                raise ValueError("Latitude must be between -90 and 90")
            update_fields["company_latitude"] = lat
        except (ValueError, TypeError):
            raise ValueError("Invalid latitude value")

    if "company_longitude" in data:
        try:
            lng = float(data["company_longitude"])
            if lng < -180 or lng > 180:
                raise ValueError("Longitude must be between -180 and 180")
            update_fields["company_longitude"] = lng
        except (ValueError, TypeError):
            raise ValueError("Invalid longitude value")

    if "allowed_radius_meters" in data:
        try:
            radius = int(data["allowed_radius_meters"])
            if radius < 10 or radius > 10000:
                raise ValueError("Radius must be between 10 meters and 100 Km")
            update_fields["allowed_radius_meters"] = radius
        except (ValueError, TypeError):
            raise ValueError("Invalid radius value")

    if "allow_wfh_access" in data:
        val = data["allow_wfh_access"]
        if isinstance(val, str):
            update_fields["allow_wfh_access"] = val.strip().lower() in ("true", "1", "yes", "on")
        else:
            update_fields["allow_wfh_access"] = bool(val)

    mgr_oid = _oid(manager_user_id)
    mgr_emp = employees().find_one({"user_id": mgr_oid}) if mgr_oid else None
    update_fields["updated_by"] = mgr_emp["_id"] if mgr_emp else None

    company_settings().update_one(
        {"_id": "company_config"},
        {"$set": update_fields},
        upsert=True,
    )
    return True


def _valid_time(t):
    if not t or ":" not in t:
        return False
    try:
        h, m = t.split(":")
        h = int(h)
        m = int(m)
        return 0 <= h <= 23 and 0 <= m <= 59
    except Exception:
        return False


# ============================================
# ACCOUNT
# ============================================

def get_my_account(user_id):
    oid = _oid(user_id)
    if not oid:
        return {}
    u = users().find_one({"_id": oid}, {"email": 1, "role": 1})
    if not u:
        return {}
    return {"email": u.get("email"), "role": u.get("role")}


def update_email(user_id, new_email, current_password):
    oid = _oid(user_id)
    if not oid:
        raise ValueError("Invalid user ID")
    new_email = (new_email or "").strip().lower()
    if not new_email:
        raise ValueError("New email is required")
    if "@" not in new_email or "." not in new_email:
        raise ValueError("Invalid email format")
    user = users().find_one({"_id": oid})
    if not user:
        raise ValueError("User not found")
    if not bcrypt.checkpw(
        (current_password or "").encode("utf-8"),
        user["password_hash"].encode("utf-8"),
    ):
        raise ValueError("Current password is incorrect")
    if new_email == user["email"]:
        raise ValueError("New email must be different")
    existing = users().find_one({"email": new_email})
    if existing:
        raise ValueError("Email is already in use")
    users().update_one(
        {"_id": oid},
        {"$set": {"email": new_email, "updated_at": _now()}},
    )
    employees().update_one(
        {"user_id": oid},
        {"$set": {"email": new_email, "updated_at": _now()}},
    )
    return new_email


def update_password(user_id, current_password, new_password):
    oid = _oid(user_id)
    if not oid:
        raise ValueError("Invalid user ID")
    if not new_password:
        raise ValueError("New password is required")
    if len(new_password) < 6:
        raise ValueError("New password must be at least 6 characters")
    user = users().find_one({"_id": oid})
    if not user:
        raise ValueError("User not found")
    if not bcrypt.checkpw(
        (current_password or "").encode("utf-8"),
        user["password_hash"].encode("utf-8"),
    ):
        raise ValueError("Current password is incorrect")
    if current_password == new_password:
        raise ValueError("New password must be different from current")
    new_hash = bcrypt.hashpw(
        new_password.encode("utf-8"), bcrypt.gensalt()
    ).decode("utf-8")
    users().update_one(
        {"_id": oid},
        {"$set": {"password_hash": new_hash, "updated_at": _now()}},
    )
    return True


def validate_password(pwd):
    if len(pwd) < 8:
        raise ValueError("Password must be 8+ characters")
    if not re.search(r"[A-Z]", pwd):
        raise ValueError("Must contain uppercase letter")
    if not re.search(r"[0-9]", pwd):
        raise ValueError("Must contain number")