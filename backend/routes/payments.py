from datetime import datetime, timezone
from flask import Blueprint, jsonify, request, g
from core import cfg, db_select, db_update, login_required, current_user, err
import services as sv

bp = Blueprint("payments", __name__)

STATUS_MAP = {"APPROVED": "approved", "DECLINED": "declined", "VOIDED": "declined", "ERROR": "declined", "PENDING": "pending"}


def apply_transaction(tx):
    """Aplica el resultado de una transacción de Wompi al pedido. Idempotente."""
    ref = tx.get("reference")
    rows = db_select("orders", wompi_reference=f"eq.{ref}", select="*", limit=1)
    if not rows:
        return None
    o = rows[0]
    if int(tx.get("amount_in_cents", 0)) != int(o["total"]) * 100:
        return None  # monto distinto: se ignora
    pay = STATUS_MAP.get(tx.get("status"), "pending")
    if o["payment_status"] == "approved":
        return o
    values = {"payment_status": pay, "wompi_tx_id": tx.get("id")}
    just_paid = pay == "approved" and o["status"] == "pending_payment"
    if just_paid:
        values.update(status="paid", paid_at=datetime.now(timezone.utc).isoformat())
    o = db_update("orders", {"id": o["id"]}, values)[0]
    if just_paid:
        notify_paid(o, tx.get("customer_email") or "")
    return o


def notify_paid(order, email):
    if not email:
        try:
            import requests
            r = requests.get(f"{cfg.SUPABASE_URL}/auth/v1/admin/users/{order['user_id']}",
                             headers={"apikey": cfg.SUPABASE_SERVICE_KEY, "Authorization": f"Bearer {cfg.SUPABASE_SERVICE_KEY}"}, timeout=8)
            if r.status_code == 200:
                email = r.json().get("email", "")
        except Exception:
            pass
    sv.send_email(email, f"Pago recibido · Pedido #{order['code']}",
                  sv.order_email_html(order, "¡Pago recibido!", "Tu restaurante ya está preparando tu pedido. Te avisaremos cuando salga."))


@bp.post("/payments/wompi/webhook")
def webhook():
    body = request.get_json(silent=True) or {}
    if not sv.wompi_verify_event(body):
        return err("Firma inválida.", 401)
    if body.get("event") == "transaction.updated":
        tx = (body.get("data") or {}).get("transaction") or {}
        apply_transaction(tx)
    return jsonify(ok=True)


@bp.post("/payments/confirm")
@login_required()
def confirm():
    """Tras volver de Wompi (?id=...), consulta la transacción y actualiza el pedido sin esperar el webhook."""
    d = request.get_json(silent=True) or {}
    tx_id, oid = d.get("transaction_id"), d.get("order_id")
    if not tx_id or not oid:
        return err("Faltan datos.")
    rows = db_select("orders", id=f"eq.{oid}", user_id=f"eq.{g.user['id']}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    tx = sv.wompi_get_transaction(tx_id)
    if not tx or tx.get("reference") != rows[0]["wompi_reference"]:
        return err("No se pudo verificar el pago.", 400)
    tx.setdefault("customer_email", g.user.get("email"))
    o = apply_transaction(tx) or rows[0]
    return jsonify(status=o["status"], payment_status=o["payment_status"])


@bp.post("/dev/orders/<oid>/mark-paid")
@login_required()
def dev_mark_paid(oid):
    """Solo para pruebas: marca como pagado sin pasar por Wompi. Requiere DEV_MODE=1 en el .env."""
    import os
    if os.environ.get("DEV_MODE") != "1":
        return err("No disponible.", 404)
    rows = db_select("orders", id=f"eq.{oid}", user_id=f"eq.{g.user['id']}", select="*", limit=1)
    if not rows:
        return err("Pedido no encontrado.", 404)
    if rows[0]["status"] != "pending_payment":
        return jsonify(order=rows[0])
    o = db_update("orders", {"id": oid}, {"status": "paid", "payment_status": "approved",
                                            "paid_at": datetime.now(timezone.utc).isoformat()})[0]
    return jsonify(order=o)
