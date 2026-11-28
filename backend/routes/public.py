from flask import Blueprint, jsonify, request
from core import cfg, db_select, err

bp = Blueprint("public", __name__)


@bp.get("/health")
def health():
    return jsonify(ok=True, supabase=bool(cfg.SUPABASE_URL), wompi=bool(cfg.WOMPI_PUBLIC_KEY))


@bp.get("/config")
def config():
    """Valores públicos que necesita el navegador (nunca claves privadas)."""
    return jsonify(
        supabaseUrl=cfg.SUPABASE_URL,
        supabaseAnonKey=cfg.SUPABASE_ANON_KEY,
        wompiEnv=cfg.WOMPI_ENV,
        cityBias=cfg.STORE_CITY_BIAS,
        freeDeliveryFrom=cfg.DELIVERY_FREE_FROM,
        devMode=__import__('os').environ.get('DEV_MODE') == '1',
    )


@bp.get("/restaurants")
def restaurants():
    params = {"select": "*", "order": "rating.desc"}
    cuisine = request.args.get("cuisine")
    q = (request.args.get("q") or "").strip()
    if cuisine and cuisine != "todos":
        params["cuisine"] = f"eq.{cuisine}"
    if q:
        safe = q.replace("*", "").replace(",", " ").replace("(", "").replace(")", "")
        params["or"] = f"(name.ilike.*{safe}*,description.ilike.*{safe}*,cuisine.ilike.*{safe}*)"
    return jsonify(restaurants=db_select("restaurants", **params))


@bp.get("/restaurants/<rid>")
def restaurant(rid):
    rows = db_select("restaurants", id=f"eq.{rid}", select="*", limit=1)
    if not rows:
        return err("Restaurante no encontrado.", 404)
    products = db_select("products", restaurant_id=f"eq.{rid}", is_available="eq.true", select="*", order="popular.desc,name.asc")
    return jsonify(restaurant=rows[0], products=products)
