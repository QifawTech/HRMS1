from datetime import datetime
from bson import ObjectId
from app.db import wfh_requests, employees, departments
from app.utils.time_utils import now_ist


def _oid(s):
    try:
        return ObjectId(s)
    except Exception:
        return None


def _parse_date(s):
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except Exception:
        return None


def _serialize(doc, emp=None, dept_name=None):
    return {
        "_id": str(doc["_id"]),
        "employee_id": str(doc["employee_id"]),
        "employee_name": (
            f"{emp.get('first_name', '')} {emp.get('last_name', '')}".strip()
            if emp
            else doc.get("employee_name", "")
        ),
        "employee_code": emp.get("employee_code", "") if emp else doc.get("employee_code", ""),
        "department_name": dept_name or doc.get("department_name", "—"),
        "start_date": doc.get("start_date"),
        "end_date": doc.get("end_date"),
        "total_days": doc.get("total_days", 1),
        "reason": doc.get("reason", ""),
        "status": doc.get("status", "Pending"),
        "manager_note": doc.get("manager_note", ""),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
        "reviewed_at": doc["reviewed_at"].isoformat() if doc.get("reviewed_at") else None,
    }


def apply_wfh_request(employee_id, data):
    oid = _oid(employee_id)
    if not oid:
        raise ValueError("Invalid employee ID")

    emp = employees().find_one({"_id": oid})
    if not emp:
        raise ValueError("Employee not found")

    start_str = (data.get("start_date") or "").strip()
    end_str = (data.get("end_date") or start_str).strip()
    reason = (data.get("reason") or "").strip()

    start_d = _parse_date(start_str)
    end_d = _parse_date(end_str)
    if not start_d or not end_d:
        raise ValueError("Valid start_date and end_date (YYYY-MM-DD) are required")
    if end_d < start_d:
        raise ValueError("End date cannot be before start date")
    if len(reason) < 5:
        raise ValueError("Please provide a valid reason (min 5 characters)")

    # Check overlapping Pending/Approved WFH requests
    overlap = wfh_requests().find_one({
        "employee_id": oid,
        "status": {"$in": ["Pending", "Approved"]},
        "start_date": {"$lte": end_str},
        "end_date": {"$gte": start_str},
    })
    if overlap:
        raise ValueError("You already have a Pending or Approved WFH request for these dates")

    total_days = (end_d - start_d).days + 1
    now = now_ist()

    doc = {
        "employee_id": oid,
        "start_date": start_str,
        "end_date": end_str,
        "total_days": total_days,
        "reason": reason,
        "status": "Pending",
        "manager_note": "",
        "created_at": now,
        "updated_at": now,
    }
    res = wfh_requests().insert_one(doc)
    doc["_id"] = res.inserted_id
    return _serialize(doc, emp)


def get_my_wfh_requests(employee_id):
    oid = _oid(employee_id)
    if not oid:
        return []
    docs = list(wfh_requests().find({"employee_id": oid}).sort("created_at", -1))
    return [_serialize(d) for d in docs]


def get_all_wfh_requests(status=None, employee_id=None):
    query = {}
    if status:
        query["status"] = status
    if employee_id:
        oid = _oid(employee_id)
        if oid:
            query["employee_id"] = oid

    docs = list(wfh_requests().find(query).sort("created_at", -1))
    result = []
    for d in docs:
        emp = employees().find_one({"_id": d["employee_id"]})
        dept_name = "—"
        if emp and emp.get("department_id"):
            dept = departments().find_one({"_id": emp["department_id"]})
            if dept:
                dept_name = dept.get("name", "—")
        result.append(_serialize(d, emp, dept_name))
    return result


def update_wfh_request_status(request_id, status, manager_user_id=None, manager_note=""):
    oid = _oid(request_id)
    if not oid:
        raise ValueError("Invalid request ID")

    if status not in ("Approved", "Rejected"):
        raise ValueError("Status must be Approved or Rejected")

    req = wfh_requests().find_one({"_id": oid})
    if not req:
        raise ValueError("WFH request not found")

    now = now_ist()
    wfh_requests().update_one(
        {"_id": oid},
        {
            "$set": {
                "status": status,
                "manager_note": (manager_note or "").strip(),
                "reviewed_by": _oid(manager_user_id) if manager_user_id else None,
                "reviewed_at": now,
                "updated_at": now,
            }
        },
    )
    updated = wfh_requests().find_one({"_id": oid})
    emp = employees().find_one({"_id": updated["employee_id"]})
    return _serialize(updated, emp)


def has_approved_wfh_on_date(employee_id, date_str):
    """Check if a specific employee has an Approved WFH request covering date_str."""
    oid = _oid(employee_id)
    if not oid or not date_str:
        return False
    doc = wfh_requests().find_one({
        "employee_id": oid,
        "status": "Approved",
        "start_date": {"$lte": date_str},
        "end_date": {"$gte": date_str},
    })
    return doc is not None