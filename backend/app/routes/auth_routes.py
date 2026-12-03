from datetime import datetime, timedelta, timezone
import bcrypt
import jwt
from flask import Blueprint, request, jsonify
from app.db import users, employees
from app.config import Config
from app.middleware.auth_middleware import token_required

auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/login", methods=["POST"])
def login():
    """Login endpoint - returns JWT token."""
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email")
    raw_password = data.get("password")

    email = raw_email.strip().lower() if isinstance(raw_email, str) else ""
    password = raw_password if isinstance(raw_password, str) else ""

    if not email or not password:
        return jsonify({"error": "Email and password required"}), 422

    # Find user
    user = users().find_one({"email": email})
    if not user:
        return jsonify({"error": "Invalid email or password"}), 401

    # Check if active
    if not user.get("is_active", True):
        return jsonify({"error": "Account is deactivated"}), 403

    # Verify password safely
    stored_hash = user.get("password_hash") or ""
    if not isinstance(stored_hash, str) or not stored_hash:
        return jsonify({"error": "Invalid email or password"}), 401

    try:
        password_ok = bcrypt.checkpw(
            password.encode("utf-8"), stored_hash.encode("utf-8")
        )
    except ValueError:
        password_ok = False

    if not password_ok:
        return jsonify({"error": "Invalid email or password"}), 401

    # Find employee record
    emp = employees().find_one({"user_id": user["_id"]})

    now_utc = datetime.now(timezone.utc)
    payload = {
        "user_id": str(user["_id"]),
        "employee_id": str(emp["_id"]) if emp else None,
        "role": user["role"],
        "exp": now_utc + timedelta(hours=Config.JWT_EXPIRY_HOURS),
        "iat": now_utc,
    }
    token = jwt.encode(payload, Config.JWT_SECRET, algorithm="HS256")
    if isinstance(token, bytes):
        token = token.decode("utf-8")

    return jsonify({
        "token": token,
        "role": user["role"],
        "user": {
            "user_id": str(user["_id"]),
            "employee_id": str(emp["_id"]) if emp else None,
            "email": user["email"],
            "first_name": emp.get("first_name") if emp else None,
            "last_name": emp.get("last_name") if emp else None,
        }
    }), 200


@auth_bp.route("/me", methods=["GET"])
@token_required
def me():
    """Get current user info from token."""
    return jsonify({"user": request.user}), 200