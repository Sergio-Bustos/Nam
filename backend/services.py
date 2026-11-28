"""Servicios externos: Wompi, geocodificación (Nominatim), rutas (OSRM / OpenRouteService), correo (Resend)."""
import hashlib
import math
import time
import requests
from core import cfg

# ── Distancia / tarifa ──────────────────────────────────────────────────

def haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def delivery_fee(distance_km, subtotal):
    if cfg.DELIVERY_FREE_FROM and subtotal >= cfg.DELIVERY_FREE_FROM:
        return 0
    fee = cfg.DELIVERY_BASE_FEE + cfg.DELIVERY_PER_KM * max(0.0, distance_km)
    return int(round(fee / 100.0) * 100)  # redondeo a 100 COP


# ── Wompi ───────────────────────────────────────────────────────────────

def wompi_integrity_signature(reference, amount_cents, currency="COP"):
    """SHA256(reference + amount_in_cents + currency + integrity_secret)"""
    raw = f"{reference}{amount_cents}{currency}{cfg.WOMPI_INTEGRITY_SECRET}"
    return hashlib.sha256(raw.encode()).hexdigest()


def wompi_verify_event(body):
    """Verifica el checksum de un evento (webhook) de Wompi."""
    sig = body.get("signature") or {}
    props = sig.get("properties") or []
    data = body.get("data") or {}
    values = []
    for path in props:
        node = data
        for part in path.split("."):
            node = node.get(part) if isinstance(node, dict) else None
        values.append("" if node is None else str(node))
    raw = "".join(values) + str(body.get("timestamp", "")) + cfg.WOMPI_EVENTS_SECRET
    expected = hashlib.sha256(raw.encode()).hexdigest()
    return bool(sig.get("checksum")) and expected.lower() == str(sig["checksum"]).lower()


def wompi_get_transaction(tx_id):
    r = requests.get(f"{cfg.wompi_api}/transactions/{tx_id}", timeout=15)
    if r.status_code != 200:
        return None
    return (r.json() or {}).get("data")


# ── Geocodificación (OpenStreetMap Nominatim) ───────────────────────────
_geo_cache = {}


def _nominatim(path, params):
    key = (path, tuple(sorted(params.items())))
    hit = _geo_cache.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    r = requests.get(
        f"https://nominatim.openstreetmap.org/{path}",
        params={**params, "format": "jsonv2", "addressdetails": 1, "accept-language": "es"},
        headers={"User-Agent": cfg.GEOCODER_USER_AGENT},
        timeout=10,
    )
    r.raise_for_status()
    data = r.json()
    if len(_geo_cache) > 300:
        _geo_cache.clear()
    _geo_cache[key] = (time.time() + 3600, data)
    return data


def geocode(query, limit=5):
    q = query if cfg.STORE_CITY_BIAS.split(",")[0].lower() in query.lower() else f"{query}, {cfg.STORE_CITY_BIAS}"
    out = []
    for it in _nominatim("search", {"q": q, "limit": limit, "countrycodes": "co"}):
        out.append({"label": it.get("display_name"), "lat": float(it["lat"]), "lng": float(it["lon"])})
    return out


def reverse_geocode(lat, lng):
    it = _nominatim("reverse", {"lat": lat, "lon": lng})
    return {"label": it.get("display_name"), "lat": lat, "lng": lng}


# ── Rutas ───────────────────────────────────────────────────────────────

def route(from_lat, from_lng, to_lat, to_lng):
    """Devuelve {distance_m, duration_s, coords:[[lat,lng],...]}. Usa ORS si hay clave, si no OSRM público."""
    if cfg.OPENROUTE_API_KEY:
        try:
            r = requests.post(
                "https://api.openrouteservice.org/v2/directions/driving-car/geojson",
                json={"coordinates": [[from_lng, from_lat], [to_lng, to_lat]]},
                headers={"Authorization": cfg.OPENROUTE_API_KEY},
                timeout=15,
            )
            if r.status_code == 200:
                f = r.json()["features"][0]
                s = f["properties"]["summary"]
                return {
                    "distance_m": s["distance"], "duration_s": s["duration"],
                    "coords": [[c[1], c[0]] for c in f["geometry"]["coordinates"]],
                }
        except requests.RequestException:
            pass
    try:
        url = f"https://router.project-osrm.org/route/v1/driving/{from_lng},{from_lat};{to_lng},{to_lat}"
        r = requests.get(url, params={"overview": "full", "geometries": "geojson"}, timeout=15)
        r.raise_for_status()
        rt = r.json()["routes"][0]
        return {
            "distance_m": rt["distance"], "duration_s": rt["duration"],
            "coords": [[c[1], c[0]] for c in rt["geometry"]["coordinates"]],
        }
    except Exception:
        d = haversine_km(from_lat, from_lng, to_lat, to_lng) * 1000
        return {"distance_m": d, "duration_s": d / 6.5, "coords": [[from_lat, from_lng], [to_lat, to_lng]], "approx": True}


# ── Correo (Resend) ─────────────────────────────────────────────────────

def send_email(to, subject, html):
    if not cfg.RESEND_API_KEY or not to:
        return False
    try:
        r = requests.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {cfg.RESEND_API_KEY}"},
            json={"from": cfg.MAIL_FROM, "to": [to], "subject": subject, "html": html},
            timeout=10,
        )
        return r.status_code < 300
    except requests.RequestException:
        return False


def money(n):
    return "$" + f"{int(n):,}".replace(",", ".")


def order_email_html(order, headline, body):
    link = f"{cfg.PUBLIC_SITE_URL}/pedido/{order['id']}"
    return f"""<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border-radius:16px;background:#fff8ea;color:#1a1410">
<h2 style="margin:0 0 8px;color:#e8336d">Ñam</h2><h3 style="margin:0 0 12px">{headline}</h3><p>{body}</p>
<p><b>Pedido #{order.get('code','')}</b> · Total {money(order.get('total',0))}</p>
<p><a href="{link}" style="display:inline-block;background:#e8336d;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">Ver mi pedido</a></p></div>"""
