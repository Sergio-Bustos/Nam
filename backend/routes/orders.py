import random
import time
from urllib.parse import urlencode
from flask import Blueprint, jsonify, request, g
from core import cfg, db_select, db_insert, db_update, login_required, err
import services as sv

bp = Blueprint("orders", __name__)

CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def new_code():
    return "".join(random.choice(CODE_CHARS) for _ in range(6))


def wompi_checkout_url(order, email):
    amount_cents = int(order["total"]) * 100
    ref = order["wompi_reference"]
    params = {
        "public-key": cfg.WOMPI_PUBLIC_KEY,
        "currency": "COP",
        "amount-in-cents": amount_cents,
        "reference": ref,
        "signature:integrity": sv.wompi_integrity_signature(ref, amount_cents),
        "redirect-url": f"{cfg.PUBLIC_SITE_URL}/pedido/{order['id']}",
    }
    if email:
        params["customer-data:email"] = email
    if order.get("phone"):
        params["customer-data:phone-number"] = order["phone"]
    return cfg.wompi_checkout + "?" + urlencode(params)


def can_view(order):
    role = g.profile.get("role")
    return role == "admin" or order["user_id"] == g.user["id"] or (role == "courier" and order.get("courier_id") in (None, g.user["id"]))


def with_items(order):
    order["items"] = db_select("order_items", order_id=f"eq.{order['id']}", select="*")
    rr = db_select("restaurants", id=f"eq.{order['restaurant_id']}", select="id,name,image_url,lat,lng,address", limit=1)
    order["restaurant"] = rr[0] if rr else None
    return order


@bp.post("/orders")
@login_required()
def create_order():
    d = request.get_json(silent=True) or {}
    rid = d.get("restaurant_id")
    items = d.get("items") or []
    lat, lng = d.get("lat"), d.get("lng")
    address = (d.get("address") or "").strip()
    phone = (d.get("phone") or "").strip()
    if not rid or not items:
        return err("Tu carrito está vacío.")
    if not address or lat is None or lng is None:
        return err("Elige una dirección de entrega en el mapa.")
    if len(phone) < 7:
        return err("Escribe un teléfono de contacto.")
    try:
        lat, lng = float(lat), float(lng)
    except (TypeError, ValueError):
        return err("Dirección no válida.")

    rr = db_select("restaurants", id=f"eq.{rid}", select="*", limit=1)
    if not rr:
        return err("Restaurante no encontrado.", 404)
    rest = rr[0]
    if not rest.get("is_open", True):
        return err("Este restaurante está cerrado ahora.")

    ids = [str(i.get("product_id")) for i in items]
    prods = db_select("products", id=f"in.({','.join(ids)})", restaurant_id=f"eq.{rid}", is_available="eq.true", select="*")
    pmap = {p["id"]: p for p in prods}
    lines, subtotal = [], 0
    for i in items:
        p = pmap.get(str(i.get("product_id")))
        try:
            qty = int(i.get("qty", 1))
        except (TypeError, ValueError):
            qty = 0
        if not p or qty < 1 or qty > 30:
            return err("Algún producto ya no está disponible. Revisa tu carrito.")
        subtotal += p["price"] * qty
        lines.append({"product_id": p["id"], "name": p["name"], "unit_price": p["price"], "qty": qty})

    if subtotal < (rest.get("min_order") or 0):
        return err(f"El pedido mínimo es {sv.money(rest['min_order'])}.")

    km = sv.haversine_km(rest["lat"], rest["lng"], lat, lng)
    if km > cfg.MAX_DELIVERY_KM:
        return err(f"Estás a {km:.1f} km; entregamos hasta {cfg.MAX_DELIVERY_KM:.0f} km.")
    fee = sv.delivery_fee(km, subtotal)
    service = int(round(subtotal * cfg.SERVICE_FEE_PCT))
    total = subtotal + fee + service
    code = new_code()
    ref = f"NAM-{code}-{int(time.time())}"

    order = db_insert("orders", {
        "code": code, "user_id": g.user["id"], "restaurant_id": rid,
        "status": "pending_payment", "payment_status": "pending",
        "subtotal": subtotal, "delivery_fee": fee, "service_fee": service, "total": total,
        "delivery_address": address, "delivery_lat": lat, "delivery_lng": lng,
        "delivery_notes": (d.get("notes") or "")[:300], "phone": phone,
        "distance_km": round(km, 2), "eta_minutes": int(rest["eta_max"] + km * 3),
        "wompi_reference": ref,
    })[0]
    db_insert("order_items", [{**l, "order_id": order["id"]} for l in lines])
    return jsonify(order=order, payment_url=wompi_checkout_url(order, g.user.get("email"))), 201


@bp.get("/orders")
@login_required()
def my_orders():
    rows = db_select("orders", user_id=f"eq.{g.user['id']}", select="*,restaurants(name,image_url)", order="created_at.desc", limit=50)
    return jsonify(orders=rows)


@bp.get("/orders/<oid>")
@login_required()
def get_order(oid):
    rows = db_select("orders", id=f"eq.{oid}", select="*", limit=1)
    if not rows or not can_view(rows[0]):
        return err("Pedido no encontrado.", 404)
    return jsonify(order=with_items(rows[0]))


@bp.post("/orders/<oid>/pay")
@login_required()
def repay(oid):
    """Genera un nuevo enlace de pago (reintento) con una referencia nueva."""
    rows = db_select("orders", id=f"eq.{oid}", user_id=f"eq.{g.user['id']}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    o = rows[0]
    if o["status"] != "pending_payment":
        return err("Este pedido ya fue pagado o cancelado.")
    ref = f"NAM-{o['code']}-{int(time.time())}"
    o = db_update("orders", {"id": oid}, {"wompi_reference": ref})[0]
    return jsonify(payment_url=wompi_checkout_url(o, g.user.get("email")))


@bp.post("/orders/<oid>/cancel")
@login_required()
def cancel(oid):
    rows = db_select("orders", id=f"eq.{oid}", user_id=f"eq.{g.user['id']}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    if rows[0]["status"] != "pending_payment":
        return err("Solo puedes cancelar pedidos sin pagar.")
    return jsonify(order=db_update("orders", {"id": oid}, {"status": "cancelled"})[0])


@bp.get("/orders/<oid>/tracking")
@login_required()
def tracking(oid):
    rows = db_select("orders", id=f"eq.{oid}", select="*", limit=1)
    if not rows or not can_view(rows[0]):
        return err("Pedido no encontrado.", 404)
    o = rows[0]
    loc = db_select("courier_locations", order_id=f"eq.{oid}", select="*", limit=1)
    courier = None
    if o.get("courier_id"):
        c = db_select("profiles", id=f"eq.{o['courier_id']}", select="full_name,phone,avatar_url", limit=1)
        courier = c[0] if c else None
    return jsonify(status=o["status"], location=loc[0] if loc else None, courier=courier)
