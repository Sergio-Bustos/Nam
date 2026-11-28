from flask import Blueprint, jsonify, request
from core import cfg, db_select, err
import services as sv

bp = Blueprint("geo", __name__)


def _f(name):
    try:
        return float(request.args.get(name))
    except (TypeError, ValueError):
        return None


@bp.get("/geocode")
def geocode():
    q = (request.args.get("q") or "").strip()
    if len(q) < 3:
        return jsonify(results=[])
    try:
        return jsonify(results=sv.geocode(q))
    except Exception:
        return err("No se pudo buscar la dirección ahora. Intenta de nuevo.", 502)


@bp.get("/reverse")
def reverse():
    lat, lng = _f("lat"), _f("lng")
    if lat is None or lng is None:
        return err("Faltan coordenadas.")
    try:
        return jsonify(sv.reverse_geocode(lat, lng))
    except Exception:
        return jsonify(label=f"{lat:.5f}, {lng:.5f}", lat=lat, lng=lng)


@bp.get("/route")
def route():
    a, b, c, d = _f("from_lat"), _f("from_lng"), _f("to_lat"), _f("to_lng")
    if None in (a, b, c, d):
        return err("Faltan coordenadas.")
    return jsonify(sv.route(a, b, c, d))


@bp.get("/quote")
def quote():
    """Costo de envío, distancia y tiempo estimado para un restaurante y una dirección."""
    rid, lat, lng = request.args.get("restaurant_id"), _f("lat"), _f("lng")
    subtotal = int(_f("subtotal") or 0)
    if not rid or lat is None or lng is None:
        return err("Faltan datos.")
    rows = db_select("restaurants", id=f"eq.{rid}", select="lat,lng,eta_min,eta_max", limit=1)
    if not rows:
        return err("Restaurante no encontrado.", 404)
    r = rows[0]
    km = sv.haversine_km(r["lat"], r["lng"], lat, lng)
    fee = sv.delivery_fee(km, subtotal)
    return jsonify(
        distance_km=round(km, 2), delivery_fee=fee,
        eta_minutes=int(r["eta_max"] + km * 3),
        in_range=km <= cfg.MAX_DELIVERY_KM, max_km=cfg.MAX_DELIVERY_KM,
        service_fee=int(round(subtotal * cfg.SERVICE_FEE_PCT)),
    )
