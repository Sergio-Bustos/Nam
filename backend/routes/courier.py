from datetime import datetime, timezone
from flask import Blueprint, jsonify, request, g
from core import cfg, db_select, db_update, db_update_where, db_upsert, login_required, err
import services as sv

bp = Blueprint("courier", __name__)

NEXT_KITCHEN = {"paid": "preparing", "preparing": "ready"}
MESSAGES = {
    "preparing": ("Estamos preparando tu pedido", "El restaurante ya está cocinando tu comida."),
    "on_the_way": ("¡Tu pedido va en camino!", "Tu repartidor salió hacia tu dirección. Síguelo en el mapa."),
    "delivered": ("¡Pedido entregado!", "Gracias por pedir con Ñam. ¡Buen provecho!"),
}


def _email_of(user_id):
    import requests
    try:
        r = requests.get(f"{cfg.SUPABASE_URL}/auth/v1/admin/users/{user_id}",
                         headers={"apikey": cfg.SUPABASE_SERVICE_KEY, "Authorization": f"Bearer {cfg.SUPABASE_SERVICE_KEY}"}, timeout=8)
        return r.json().get("email", "") if r.status_code == 200 else ""
    except Exception:
        return ""


def _notify(order, status):
    if status in MESSAGES:
        h, b = MESSAGES[status]
        sv.send_email(_email_of(order["user_id"]), f"{h} · #{order['code']}", sv.order_email_html(order, h, b))


@bp.get("/courier/jobs")
@login_required(roles=["courier", "admin"])
def jobs():
    available = db_select("orders", status="eq.ready", courier_id="is.null",
                          select="*,restaurants(name,address,lat,lng,image_url)", order="paid_at.asc", limit=30)
    mine = db_select("orders", courier_id=f"eq.{g.user['id']}", status="in.(ready,on_the_way)",
                     select="*,restaurants(name,address,lat,lng,image_url)", order="paid_at.asc")
    return jsonify(available=available, mine=mine)


@bp.post("/courier/orders/<oid>/accept")
@login_required(roles=["courier", "admin"])
def accept(oid):
    rows = db_select("orders", id=f"eq.{oid}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    o = rows[0]
    if o["status"] != "ready" or o.get("courier_id"):
        return err("Este pedido ya fue tomado.", 409)
    # actualización condicional: evita que dos repartidores tomen el mismo pedido
    rows = db_update_where("orders", {"id": f"eq.{oid}", "courier_id": "is.null", "status": "eq.ready"}, {"courier_id": g.user["id"]})
    if not rows:
        return err("Otro repartidor lo tomó primero.", 409)
    return jsonify(order=rows[0])


@bp.post("/courier/orders/<oid>/status")
@login_required(roles=["courier", "admin"])
def courier_status(oid):
    new = (request.get_json(silent=True) or {}).get("status")
    rows = db_select("orders", id=f"eq.{oid}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    o = rows[0]
    if g.profile["role"] != "admin" and o.get("courier_id") != g.user["id"]:
        return err("Este pedido no es tuyo.", 403)
    allowed = {"ready": "on_the_way", "on_the_way": "delivered"}
    if allowed.get(o["status"]) != new:
        return err("Cambio de estado no permitido.")
    vals = {"status": new}
    if new == "delivered":
        vals["delivered_at"] = datetime.now(timezone.utc).isoformat()
    o = db_update("orders", {"id": oid}, vals)[0]
    _notify(o, new)
    return jsonify(order=o)


@bp.post("/courier/location")
@login_required(roles=["courier", "admin"])
def location():
    d = request.get_json(silent=True) or {}
    try:
        oid, lat, lng = d["order_id"], float(d["lat"]), float(d["lng"])
    except (KeyError, TypeError, ValueError):
        return err("Datos de ubicación no válidos.")
    rows = db_select("orders", id=f"eq.{oid}", select="courier_id,status", limit=1)
    if not rows or (g.profile["role"] != "admin" and rows[0].get("courier_id") != g.user["id"]):
        return err("Este pedido no es tuyo.", 403)
    if rows[0]["status"] != "on_the_way":
        return err("El pedido no está en camino.")
    db_upsert("courier_locations", {
        "order_id": oid, "courier_id": g.user["id"], "lat": lat, "lng": lng,
        "heading": d.get("heading"), "updated_at": datetime.now(timezone.utc).isoformat(),
    }, "order_id")
    return jsonify(ok=True)


# ── Cocina del restaurante (admin) ──────────────────────────────────────
@bp.post("/admin/orders/<oid>/advance")
@login_required(roles=["admin"])
def advance_kitchen(oid):
    rows = db_select("orders", id=f"eq.{oid}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    nxt = NEXT_KITCHEN.get(rows[0]["status"])
    if not nxt:
        return err("No hay siguiente paso para este pedido.")
    o = db_update("orders", {"id": oid}, {"status": nxt})[0]
    _notify(o, nxt)
    return jsonify(order=o)


@bp.get("/admin/orders")
@login_required(roles=["admin"])
def admin_orders():
    rows = db_select("orders", status="in.(paid,preparing,ready,on_the_way)", select="*,restaurants(name)", order="created_at.desc", limit=60)
    return jsonify(orders=rows)
