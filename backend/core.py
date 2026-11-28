"""Configuración, cliente de Supabase (PostgREST) y autenticación."""
import os
import time
import functools
import requests
from flask import request, jsonify, g

# ── .env ────────────────────────────────────────────────────────────────
try:
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
except Exception:  # python-dotenv no instalado: lector mínimo
    _p = os.path.join(os.path.dirname(__file__), ".env")
    if os.path.exists(_p):
        for _l in open(_p, encoding="utf-8"):
            _l = _l.strip()
            if _l and not _l.startswith("#") and "=" in _l:
                _k, _v = _l.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))


def env(name, default=""):
    return os.environ.get(name, default).strip()


class Config:
    SUPABASE_URL = env("SUPABASE_URL").rstrip("/")
    SUPABASE_ANON_KEY = env("SUPABASE_ANON_KEY")
    SUPABASE_SERVICE_KEY = env("SUPABASE_SERVICE_KEY")

    WOMPI_PUBLIC_KEY = env("WOMPI_PUBLIC_KEY")
    WOMPI_PRIVATE_KEY = env("WOMPI_PRIVATE_KEY")
    WOMPI_INTEGRITY_SECRET = env("WOMPI_INTEGRITY_SECRET")
    WOMPI_EVENTS_SECRET = env("WOMPI_EVENTS_SECRET")
    WOMPI_ENV = env("WOMPI_ENV", "sandbox")  # sandbox | production

    RESEND_API_KEY = env("RESEND_API_KEY")
    MAIL_FROM = env("MAIL_FROM", "Ñam <onboarding@resend.dev>")

    OPENROUTE_API_KEY = env("OPENROUTE_API_KEY")  # opcional (si no, usa OSRM público)
    GEOCODER_USER_AGENT = env("GEOCODER_USER_AGENT", "nam-domicilios/1.0 (contacto@tudominio.com)")

    PUBLIC_SITE_URL = env("PUBLIC_SITE_URL", "http://localhost:5000").rstrip("/")
    ALLOWED_ORIGINS = [o.strip().rstrip("/") for o in env("ALLOWED_ORIGINS", "http://localhost:5000").split(",") if o.strip()]

    STORE_CITY_BIAS = env("STORE_CITY_BIAS", "Cali, Colombia")
    DELIVERY_BASE_FEE = int(env("DELIVERY_BASE_FEE", "3000"))     # COP
    DELIVERY_PER_KM = int(env("DELIVERY_PER_KM", "900"))          # COP
    DELIVERY_FREE_FROM = int(env("DELIVERY_FREE_FROM", "80000"))  # COP, 0 = nunca gratis
    SERVICE_FEE_PCT = float(env("SERVICE_FEE_PCT", "0.03"))
    MAX_DELIVERY_KM = float(env("MAX_DELIVERY_KM", "12"))

    @property
    def wompi_api(self):
        return "https://production.wompi.co/v1" if self.WOMPI_ENV == "production" else "https://sandbox.wompi.co/v1"

    @property
    def wompi_checkout(self):
        return "https://checkout.wompi.co/p/"


cfg = Config()


# ── Supabase REST (PostgREST) con service key ───────────────────────────
class DBError(Exception):
    def __init__(self, status, body):
        super().__init__(f"Supabase {status}: {body}")
        self.status, self.body = status, body


def _headers(prefer=None):
    h = {
        "apikey": cfg.SUPABASE_SERVICE_KEY,
        "Authorization": f"Bearer {cfg.SUPABASE_SERVICE_KEY}",
        "Content-Type": "application/json",
    }
    if prefer:
        h["Prefer"] = prefer
    return h


def db(method, table, params=None, json=None, prefer="return=representation"):
    url = f"{cfg.SUPABASE_URL}/rest/v1/{table}"
    r = requests.request(method, url, headers=_headers(prefer), params=params, json=json, timeout=15)
    if r.status_code >= 300:
        raise DBError(r.status_code, r.text)
    return r.json() if r.text else []


def db_select(table, **params):
    return db("GET", table, params=params, prefer=None)


def db_insert(table, rows):
    return db("POST", table, json=rows)


def db_update(table, match, values):
    params = {k: f"eq.{v}" for k, v in match.items()}
    return db("PATCH", table, params=params, json=values)


def db_update_where(table, params, values):
    """PATCH con filtros arbitrarios de PostgREST (ej. is.null). Devuelve las filas modificadas."""
    return db("PATCH", table, params=params, json=values)


def db_upsert(table, rows, on_conflict):
    return db("POST", table, params={"on_conflict": on_conflict}, json=rows,
              prefer="resolution=merge-duplicates,return=representation")


# ── Autenticación: valida el JWT de Supabase llamando a /auth/v1/user ───
_token_cache = {}  # token -> (expira, user)


def _user_from_token(token):
    now = time.time()
    hit = _token_cache.get(token)
    if hit and hit[0] > now:
        return hit[1]
    r = requests.get(
        f"{cfg.SUPABASE_URL}/auth/v1/user",
        headers={"apikey": cfg.SUPABASE_ANON_KEY, "Authorization": f"Bearer {token}"},
        timeout=10,
    )
    if r.status_code != 200:
        return None
    user = r.json()
    if len(_token_cache) > 500:
        _token_cache.clear()
    _token_cache[token] = (now + 60, user)
    return user


def current_user():
    h = request.headers.get("Authorization", "")
    if not h.lower().startswith("bearer "):
        return None
    return _user_from_token(h.split(" ", 1)[1].strip())


def get_profile(user_id):
    rows = db_select("profiles", id=f"eq.{user_id}", select="*", limit=1)
    return rows[0] if rows else None


def login_required(roles=None):
    """Decorador. roles: lista de roles permitidos (customer, courier, admin)."""
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*a, **kw):
            user = current_user()
            if not user:
                return jsonify(error="Debes iniciar sesión."), 401
            profile = get_profile(user["id"]) or {"id": user["id"], "role": "customer"}
            if roles and profile.get("role") not in roles:
                return jsonify(error="No tienes permiso para esto."), 403
            g.user, g.profile = user, profile
            return fn(*a, **kw)
        return wrapper
    return deco


def err(msg, code=400):
    return jsonify(error=msg), code
