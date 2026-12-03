import os
from app import create_app
from app.config import Config
from app.db import warmup

app = create_app()

# Warm up DB & ensure indexes once when module loads (safe if DB unreachable)
try:
    warmup()
except Exception as e:
    print(f"⚠️  Warmup warning: {e}")


if __name__ == "__main__":
    port = Config.FLASK_PORT
    env = (os.getenv("FLASK_ENV") or "development").strip().lower()

    if env == "development":
        print(f"🚀 Dev server: http://localhost:{port}")
        app.run(
            host=Config.FLASK_HOST,
            port=port,
            debug=True,
            use_reloader=False,   # Windows socket error fix
        )
    else:
        Config.validate()
        from waitress import serve
        print(f"🚀 Production server started on port: {port} (Ready for ECS/Docker)")
        serve(
            app,
            host=Config.FLASK_HOST,
            port=port,
            threads=8,              # ✅ Concurrent requests
            connection_limit=100,   # ✅ Max connections
            channel_timeout=120,    # ✅ 2 min timeout
        )