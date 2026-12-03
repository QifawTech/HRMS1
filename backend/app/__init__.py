from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from werkzeug.utils import safe_join
from app.config import Config
import os


def _get_allowed_origins():
    raw = (os.getenv("ALLOWED_ORIGINS") or "").strip()
    if not raw:
        return [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    if raw == "*":
        return "*"
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def create_app():
    """Flask application factory."""
    app = Flask(__name__)
    app.config.from_object(Config)

    allowed_origins = _get_allowed_origins()

    # ============================================
    # ✅ CORS — Restricted to configured origins
    # ============================================
    CORS(
        app,
        resources={r"/*": {"origins": allowed_origins}},
        supports_credentials=False,
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    )

    app.config["MAX_CONTENT_LENGTH"] = int(
        os.getenv("MAX_CONTENT_LENGTH_BYTES", 20 * 1024 * 1024)
    )

    # ============================================
    # Serve uploaded files safely
    # ============================================
    BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    UPLOAD_DIR = os.path.abspath(os.path.join(BASE_DIR, "uploads"))

    @app.route("/uploads/<path:filepath>")
    def serve_upload(filepath):
        if ".." in filepath or filepath.startswith("/") or filepath.startswith("\\"):
            return jsonify({"error": "Invalid path"}), 400

        target_path = safe_join(UPLOAD_DIR, filepath)
        if not target_path:
            return jsonify({"error": "Invalid path"}), 400

        real_target = os.path.abspath(target_path)
        if not real_target.startswith(UPLOAD_DIR + os.sep):
            return jsonify({"error": "Access denied"}), 403

        if not os.path.isfile(real_target):
            return jsonify({"error": "File not found"}), 404

        rel_dir = os.path.dirname(filepath)
        filename = os.path.basename(filepath)
        return send_from_directory(os.path.join(UPLOAD_DIR, rel_dir), filename)

    # ============================================
    # Import blueprints
    # ============================================
    from app.routes.auth_routes import auth_bp
    from app.routes.department_routes import department_bp
    from app.routes.designation_routes import designation_bp
    from app.routes.employee_routes import employee_bp
    from app.routes.attendance_routes import attendance_bp
    from app.routes.leave_routes import leave_bp
    from app.routes.dashboard_routes import dashboard_bp
    from app.routes.announcement_routes import announcement_bp
    from app.routes.notification_routes import notification_bp
    from app.routes.task_routes import task_bp
    from app.routes.document_routes import document_bp
    from app.routes.resignation_routes import resignation_bp
    from app.routes.report_routes import report_bp
    from app.routes.settings_routes import settings_bp
    from app.routes.payroll_routes import payroll_bp
    from app.routes.shift_routes import shift_bp
    from app.routes.insurance_routes import insurance_bp
    from app.routes.holiday_routes import holiday_bp
    from app.routes.project_routes import project_bp
    from app.routes.complaint_routes import complaint_bp
    from app.routes.wfh_routes import wfh_bp

    # ============================================
    # Register blueprints
    # ============================================
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(department_bp, url_prefix="/api/departments")
    app.register_blueprint(designation_bp, url_prefix="/api/designations")
    app.register_blueprint(employee_bp, url_prefix="/api/employees")
    app.register_blueprint(attendance_bp, url_prefix="/api/attendance")
    app.register_blueprint(leave_bp, url_prefix="/api/leaves")
    app.register_blueprint(dashboard_bp, url_prefix="/api/dashboard")
    app.register_blueprint(announcement_bp, url_prefix="/api/announcements")
    app.register_blueprint(notification_bp, url_prefix="/api/notifications")
    app.register_blueprint(task_bp, url_prefix="/api/tasks")
    app.register_blueprint(document_bp, url_prefix="/api/documents")
    app.register_blueprint(resignation_bp, url_prefix="/api/resignations")
    app.register_blueprint(settings_bp, url_prefix="/api/settings")
    app.register_blueprint(report_bp, url_prefix="/api/reports")
    app.register_blueprint(payroll_bp, url_prefix="/api/payroll")
    app.register_blueprint(shift_bp, url_prefix="/api/shifts")
    app.register_blueprint(insurance_bp, url_prefix="/api/insurances")
    app.register_blueprint(holiday_bp, url_prefix="/api/holidays")
    app.register_blueprint(project_bp, url_prefix="/api/projects")
    app.register_blueprint(complaint_bp, url_prefix="/api/complaints")
    app.register_blueprint(wfh_bp, url_prefix="/api/wfh")

    # ============================================
    # Health check
    # ============================================
    @app.route("/")
    def index():
        return jsonify({
            "message": "Employee ERP API is running",
            "status": "ok",
        }), 200

    @app.route("/health")
    def health():
        return jsonify({"status": "ok"}), 200

    # ============================================
    # Error handlers
    # ============================================
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Endpoint not found"}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"error": "Internal server error"}), 500

    return app