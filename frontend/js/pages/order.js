import { api } from '../api.js';
import { sb, appConfig } from '../auth.js';
import { createMap, emojiIcon, glideTo, fit, L } from '../map.js';
import { esc, icon, money, fmtDate, STATUS, STEPS, toast, loading } from '../ui.js';

export default async function order({ root, params, query, navigate }) {
  const id = params.id;
  root.innerHTML = `<section class="wrap narrow">${loading('Cargando tu pedido…')}</section>`;

  // Regreso desde Wompi: ?id=<transacción>
  const tx = query.get('id');
  if (tx) {
    history.replaceState({}, '', `/pedido/${id}`);
    try { await api('/payments/confirm', { method: 'POST', body: { order_id: id, transaction_id: tx } }); } catch (e) { toast(e.message, 'err'); }
  }

  let o;
  try { o = (await api(`/orders/${id}`)).order; }
  catch (e) { root.innerHTML = `<section class="wrap narrow center"><h1 class="h1">${esc(e.message)}</h1><a class="btn" href="/pedidos" data-link>Mis pedidos</a></section>`; return; }

  root.innerHTML = `<div id="op"><section class="wrap order">
    <div class="o-head"><div><a class="back" href="/pedidos" data-link>← Mis pedidos</a><h1 class="h1">Pedido #${esc(o.code)}</h1><p class="muted">${esc(o.restaurant?.name || '')} · ${fmtDate(o.created_at)}</p></div><span id="badge" class="st"></span></div>
    <div id="banner"></div>
    <div class="o-grid">
      <div class="o-main">
        <div class="panel" id="mapPanel"><div id="map" class="map tall"></div>
          <div class="eta" id="eta"></div></div>
        <div class="panel"><h2 class="h3">Estado</h2><ol class="steps" id="steps"></ol></div>
      </div>
      <aside class="o-side">
        <div class="panel" id="courier" hidden></div>
        <div class="panel"><h2 class="h3">Resumen</h2>
          <ul class="sum-list">${o.items.map((i) => `<li><span>${i.qty}× ${esc(i.name)}</span><b>${money(i.qty * i.unit_price)}</b></li>`).join('')}</ul>
          <div class="sum"><div class="row"><span>Subtotal</span><b>${money(o.subtotal)}</b></div><div class="row"><span>Envío</span><b>${o.delivery_fee ? money(o.delivery_fee) : 'Gratis'}</b></div><div class="row"><span>Servicio</span><b>${money(o.service_fee)}</b></div><div class="row total"><span>Total</span><b>${money(o.total)}</b></div></div>
          <p class="muted small">${icon('pin', 15)} ${esc(o.delivery_address)}</p>
        </div>
      </aside>
    </div></section></div>`;
  const q = (s) => root.querySelector(s);
  const dest = [o.delivery_lat, o.delivery_lng];
  const rest = o.restaurant ? [o.restaurant.lat, o.restaurant.lng] : dest;

  const map = createMap(q('#map'), dest, 14);
  L.marker(dest, { icon: emojiIcon('🏠'), interactive: false }).addTo(map);
  L.marker(rest, { icon: emojiIcon(o.restaurant ? '🍽️' : '📍'), interactive: false }).addTo(map);
  fit(map, [dest, rest]);
  let rider = null, etaAt = 0, routeLine = null, lastLoc = null;

  function paint() {
    const st = STATUS[o.status] || { label: o.status, step: 0 };
    const b = q('#badge'); b.textContent = st.label; b.className = `st st-${o.status}`;
    q('#steps').innerHTML = STEPS.map((s, i) => `<li class="${o.status === 'cancelled' ? '' : i < st.step ? 'done' : i === st.step ? 'now' : ''}"><span class="dotn">${i < st.step ? icon('check', 14) : ''}</span>${s}</li>`).join('');
    const bn = q('#banner');
    if (o.status === 'pending_payment') {
      bn.innerHTML = `<div class="warn-box"><b>Falta el pago.</b> Tu pedido no se envía al restaurante hasta que se confirme.
        <div class="btn-row"><button class="btn sm" id="repay">Pagar ahora</button><button class="btn ghost sm" id="cancel">Cancelar pedido</button>${appConfig.devMode ? '<button class="btn dark sm" id="devpay">Simular pago (pruebas)</button>' : ''}</div></div>`;
      q('#repay').onclick = async () => { try { const r = await api(`/orders/${id}/pay`, { method: 'POST' }); location.href = r.payment_url; } catch (e) { toast(e.message, 'err'); } };
      q('#cancel').onclick = async () => { if (!confirm('¿Cancelar este pedido?')) return; try { o = { ...o, ...(await api(`/orders/${id}/cancel`, { method: 'POST' })).order }; paint(); } catch (e) { toast(e.message, 'err'); } };
      const dp = q('#devpay'); if (dp) dp.onclick = async () => { try { o = { ...o, ...(await api(`/dev/orders/${id}/mark-paid`, { method: 'POST' })).order }; paint(); } catch (e) { toast(e.message, 'err'); } };
    } else if (o.status === 'delivered') bn.innerHTML = `<div class="ok-box">🎉 <b>¡Pedido entregado!</b> Buen provecho.</div>`;
    else if (o.status === 'cancelled') bn.innerHTML = `<div class="warn-box">Este pedido fue cancelado.</div>`;
    else if (o.payment_status === 'declined') bn.innerHTML = `<div class="warn-box">El pago fue rechazado.</div>`;
    else bn.innerHTML = '';
    q('#mapPanel').classList.toggle('dim', ['pending_payment', 'cancelled'].includes(o.status));
    const eta = q('#eta');
    if (o.status === 'on_the_way') { /* lo dibuja updateLoc */ }
    else if (o.status === 'delivered') eta.innerHTML = '';
    else eta.innerHTML = `<span>${icon('clock', 16)} Llegada estimada: ~${o.eta_minutes} min desde que salga</span>`;
    if (o.status === 'on_the_way') pollTracking();
  }

  async function updateLoc(loc, courier) {
    const c = q('#courier');
    if (courier) { c.hidden = false; c.innerHTML = `<h2 class="h3">Tu repartidor</h2><div class="courier"><div class="avatar big">${esc((courier.full_name || '?').charAt(0).toUpperCase())}</div><div><b>${esc(courier.full_name || 'Repartidor')}</b>${courier.phone ? `<br><a class="muted small" href="tel:${esc(courier.phone)}">${icon('phone', 14)} ${esc(courier.phone)}</a>` : ''}</div></div>`; }
    if (!loc) { q('#eta').innerHTML = `<span>${icon('bike', 16)} Tu repartidor está por salir…</span>`; return; }
    const pt = [loc.lat, loc.lng];
    if (!rider) { rider = L.marker(pt, { icon: emojiIcon('🛵', 'rider'), zIndexOffset: 1000 }).addTo(map); fit(map, [pt, dest]); }
    else glideTo(rider, pt);
    lastLoc = pt;
    if (Date.now() - etaAt > 12000) {
      etaAt = Date.now();
      try {
        const r = await api(`/route?from_lat=${pt[0]}&from_lng=${pt[1]}&to_lat=${dest[0]}&to_lng=${dest[1]}`, { auth: false });
        if (routeLine) routeLine.setLatLngs(r.coords); else routeLine = L.polyline(r.coords, { color: '#ff3d6e', weight: 5, opacity: .85, dashArray: '2 10', lineCap: 'round' }).addTo(map);
        const min = Math.max(1, Math.round(r.duration_s / 60));
        q('#eta').innerHTML = `<span>${icon('bike', 16)} Llega en <b>${min} min</b> · ${(r.distance_m / 1000).toFixed(1)} km</span>`;
      } catch { /* sin ETA */ }
    }
  }

  let polling = false;
  async function pollTracking() {
    if (polling) return; polling = true;
    try { const t = await api(`/orders/${id}/tracking`); await updateLoc(t.location, t.courier); } catch { /* reintenta */ } finally { polling = false; }
  }
  paint();
  if (o.status === 'on_the_way') pollTracking();

  // Tiempo real (Supabase Realtime) + respaldo con sondeo cada 6 s
  const ch = sb.channel(`order-${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, async () => {
      try { o = (await api(`/orders/${id}`)).order; paint(); } catch { /* nada */ }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'courier_locations', filter: `order_id=eq.${id}` }, (p) => {
      if (p.new && p.new.lat) updateLoc(p.new, null);
    })
    .subscribe();
  const poll = setInterval(async () => {
    if (['delivered', 'cancelled'].includes(o.status)) return;
    try {
      const fresh = (await api(`/orders/${id}`)).order;
      if (fresh.status !== o.status) { o = fresh; paint(); }
      if (o.status === 'on_the_way') pollTracking();
    } catch { /* nada */ }
  }, 6000);

  return () => { clearInterval(poll); sb.removeChannel(ch); map.remove(); void lastLoc; };
}
