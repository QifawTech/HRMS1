from flask import Blueprint, request, jsonify, make_response
from app.middleware.auth_middleware import token_required, role_required
from app.services import wfh_service as svc

wfh_bp = Blueprint("wfh", __name__)


def _preflight():
    resp = make_response("", 204)
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    return resp


@wfh_bp.route("/apply", methods=["POST", "OPTIONS"])
@token_required
def apply_wfh():
    if request.method == "OPTIONS":
        return _preflight()
    employee_id = request.user.get("employee_id")
    if not employee_id:
        return jsonify({"error": "Employee ID not found"}), 400
    try:
        data = request.get_json() or {}
        result = svc.apply_wfh_request(employee_id, data)
        return jsonify(result), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": f"Failed: {str(e)}"}), 500


@wfh_bp.route("/my-requests", methods=["GET", "OPTIONS"])
@token_required
def my_wfh_requests():
    if request.method == "OPTIONS":
        return _preflight()
    employee_id = request.user.get("employee_id")
    if not employee_id:
        return jsonify({"error": "Employee ID not found"}), 400
    return jsonify(svc.get_my_wfh_requests(employee_id)), 200


@wfh_bp.route("/all", methods=["GET", "OPTIONS"])
@token_required
@role_required("MANAGER")
def all_wfh_requests():
    if request.method == "OPTIONS":
        return _preflight()
    status = request.args.get("status", "").strip() or None
    employee_id = request.args.get("employee_id", "").strip() or None
    return jsonify(svc.get_all_wfh_requests(status=status, employee_id=employee_id)), 200


@wfh_bp.route("/<request_id>/status", methods=["PUT", "OPTIONS"])
@token_required
@role_required("MANAGER")
def update_status(request_id):
    if request.method == "OPTIONS":
        return _preflight()
    try:
        data = request.get_json() or {}
        status = data.get("status")
        manager_note = data.get("manager_note", "")
        manager_user_id = request.user.get("user_id")
        result = svc.update_wfh_request_status(
            request_id, status, manager_user_id, manager_note
        )
        return jsonify(result), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": f"Failed: {str(e)}"}), 500