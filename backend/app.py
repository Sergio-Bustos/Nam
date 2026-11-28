"""Ñam · API Flask. Sirve también el frontend en local (carpeta ../frontend)."""
import os
from flask import Flask, jsonify, request, send_from_directory
from core import cfg, DBError
from routes import public, geo, orders, payments, courier

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend")


def create_app():
    app = Flask(__name__, static_folder=None)
    app.config["JSON_AS_ASCII"] = False
    app.json.ensure_ascii = False

    for mod in (public, geo, orders, payments, courier):
        app.register_blueprint(mod.bp, url_prefix="/api")

    # CORS manual (solo orígenes permitidos)
    @app.after_request
    def cors(resp):
        origin = request.headers.get("Origin", "").rstrip("/")
        if origin and origin in cfg.ALLOWED_ORIGINS:
            resp.headers["Access-Control-Allow-Origin"] = origin
            resp.headers["Vary"] = "Origin"
            resp.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
            resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS"
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        return resp

    @app.route("/api/<path:_>", methods=["OPTIONS"])
    def preflight(_):
        return ("", 204)

    @app.errorhandler(DBError)
    def db_error(e):
        app.logger.error("DB error: %s", e)
        return jsonify(error="Error de base de datos. Revisa los registros del servidor."), 500

    @app.errorhandler(404)
    def not_found(e):
        if request.path.startswith("/api/"):
            return jsonify(error="No encontrado."), 404
        return spa("")

    # Frontend estático + fallback SPA (solo para desarrollo local)
    @app.get("/", defaults={"path": ""})
    @app.get("/<path:path>")
    def spa(path):
        full = os.path.join(ROOT, path)
        if path and os.path.isfile(full):
            return send_from_directory(ROOT, path)
        return send_from_directory(ROOT, "index.html")

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=os.environ.get("FLASK_DEBUG") == "1")
