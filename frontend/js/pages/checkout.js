import { api } from '../api.js';
import { cart, cartSubtotal, clearCart, onCart } from '../store.js';
import { session } from '../auth.js';
import { createMap, emojiIcon, L } from '../map.js';
import { esc, icon, money, toast } from '../ui.js';

export default function checkout({ root, navigate }) {
  const c = cart();
  if (!c.restaurant || !Object.keys(c.items).length) {
    root.innerHTML = `<section class="wrap narrow center"><div class="empty"><div class="empty-art">🛒</div><h3>Tu carrito está vacío</h3><p>Elige algo rico para continuar.</p><a class="btn" href="/explorar" data-link>Ver restaurantes</a></div></section>`;
    return;
  }
  const rest = c.restaurant;
  let paying = false, pos = null, address = '', quote = null, timer, qSeq = 0;

  root.innerHTML = `<div id="cp"><section class="wrap checkout">
    <h1 class="h1">Finalizar pedido</h1>
    <div class="co-grid">
      <div class="co-main">
        <div class="panel"><h2 class="h3">1 · ¿Dónde te lo llevamos?</h2>
          <div class="addr-row"><label class="search">${icon('pin')}<input id="addr" placeholder="Escribe tu dirección (ej. Cra 24 #5-80)" autocomplete="street-address"></label>
            <button class="btn ghost" id="gps" type="button">Usar mi ubicación</button></div>
          <ul id="sug" class="sug" hidden></ul>
          <div id="map" class="map"></div>
          <p class="muted small">Arrastra el pin para ajustar la entrada exacta.</p>
          <label>Indicaciones para el repartidor (opcional)<input id="notes" maxlength="300" placeholder="Apto 302, portería azul, timbre dañado…"></label>
        </div>
        <div class="panel"><h2 class="h3">2 · Contacto</h2>
          <label>Teléfono<input id="phone" type="tel" autocomplete="tel" placeholder="300 123 4567" value="${esc(session.profile?.phone || '')}"></label></div>
      </div>
      <aside class="co-side"><div class="panel sticky-p">
        <h2 class="h3">Tu pedido en ${esc(rest.name)}</h2>
        <ul class="sum-list" id="items"></ul>
        <div class="sum" id="sum"></div>
        <p class="form-err" id="err" role="alert"></p>
        <button class="btn lg block" id="pay" disabled>Pagar con Wompi</button>
        <p class="muted small center">🔒 Pago seguro con tarjeta, PSE o Nequi.</p>
      </div></aside>
    </div></section></div>`;
  const q = (s) => root.querySelector(s);
  const err = (m) => { q('#err').textContent = m || ''; };

  // Mapa
  const center = [rest.lat || 3.4516, rest.lng || -76.532];
  const map = createMap(q('#map'), center, 14);
  L.marker(center, { icon: emojiIcon(rest.emoji || '🍽️'), interactive: false }).addTo(map);
  let marker = null;
  function setPos(lat, lng, label, fly = true) {
    pos = { lat, lng };
    if (label) { address = label; q('#addr').value = label; }
    if (!marker) {
      marker = L.marker([lat, lng], { draggable: true, icon: emojiIcon('📍', 'me') }).addTo(map);
      marker.on('dragend', async () => {
        const p = marker.getLatLng();
        const r = await api(`/reverse?lat=${p.lat}&lng=${p.lng}`, { auth: false }).catch(() => null);
        setPos(p.lat, p.lng, r?.label || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`, false);
      });
    } else marker.setLatLng([lat, lng]);
    if (fly) map.flyTo([lat, lng], 16, { duration: 0.8 });
    refreshQuote();
  }
  map.on('click', async (e) => {
    const r = await api(`/reverse?lat=${e.latlng.lat}&lng=${e.latlng.lng}`, { auth: false }).catch(() => null);
    setPos(e.latlng.lat, e.latlng.lng, r?.label || `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`, false);
  });

  // Búsqueda de dirección
  const sug = q('#sug');
  q('#addr').addEventListener('input', (e) => {
    clearTimeout(timer);
    const v = e.target.value.trim();
    if (v.length < 4) { sug.hidden = true; return; }
    timer = setTimeout(async () => {
      try {
        const { results } = await api(`/geocode?q=${encodeURIComponent(v)}`, { auth: false });
        sug.innerHTML = results.length ? results.map((r, i) => `<li><button type="button" data-i="${i}">${icon('pin', 16)} ${esc(r.label)}</button></li>`).join('') : '<li class="muted pad">Sin resultados, toca el mapa para elegir el punto.</li>';
        sug._r = results; sug.hidden = false;
      } catch (e2) { err(e2.message); }
    }, 450);
  });
  sug.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const r = sug._r[b.dataset.i];
    sug.hidden = true;
    setPos(r.lat, r.lng, r.label.split(',').slice(0, 3).join(','));
  });
  q('#gps').onclick = () => {
    if (!navigator.geolocation) return toast('Tu navegador no permite ubicación.', 'err');
    q('#gps').textContent = 'Buscando…';
    navigator.geolocation.getCurrentPosition(async (p) => {
      q('#gps').textContent = 'Usar mi ubicación';
      const r = await api(`/reverse?lat=${p.coords.latitude}&lng=${p.coords.longitude}`, { auth: false }).catch(() => null);
      setPos(p.coords.latitude, p.coords.longitude, r?.label?.split(',').slice(0, 3).join(',') || 'Mi ubicación actual');
    }, () => { q('#gps').textContent = 'Usar mi ubicación'; toast('No pudimos obtener tu ubicación. Escribe la dirección.', 'err'); }, { enableHighAccuracy: true, timeout: 10000 });
  };

  // Resumen
  function draw() {
    const sub = cartSubtotal();
    q('#items').innerHTML = Object.values(cart().items).map((i) => `<li><span>${i.qty}× ${esc(i.name)}</span><b>${money(i.qty * i.price)}</b></li>`).join('');
    const fee = quote ? quote.delivery_fee : null, svc = quote ? quote.service_fee : null;
    const total = sub + (fee || 0) + (svc || 0);
    q('#sum').innerHTML = `
      <div class="row"><span>Subtotal</span><b>${money(sub)}</b></div>
      <div class="row"><span>Envío${quote ? ` · ${quote.distance_km} km` : ''}</span><b>${quote ? (fee === 0 ? '¡Gratis!' : money(fee)) : 'Elige dirección'}</b></div>
      <div class="row"><span>Tarifa de servicio</span><b>${quote ? money(svc) : '—'}</b></div>
      <div class="row total"><span>Total</span><b>${money(total)}</b></div>
      ${quote ? `<p class="muted small">Llegada estimada: ~${quote.eta_minutes} min</p>` : ''}`;
    const min = rest.min_order || 0;
    const ok = quote && quote.in_range && sub >= min;
    q('#pay').disabled = !ok;
    if (quote && !quote.in_range) err(`Estás fuera de la zona de entrega (máx. ${quote.max_km} km).`);
    else if (sub < min) err(`El pedido mínimo en ${rest.name} es ${money(min)}.`);
    else err('');
  }
  async function refreshQuote() {
    if (!pos) return draw();
    const my = ++qSeq;
    try {
      const r = await api(`/quote?restaurant_id=${rest.id}&lat=${pos.lat}&lng=${pos.lng}&subtotal=${cartSubtotal()}`, { auth: false });
      if (my === qSeq) { quote = r; draw(); }
    } catch (e) { err(e.message); }
  }
  draw();
  const off = onCart(() => { if (paying) return; if (!Object.keys(cart().items).length) navigate('/explorar'); else refreshQuote(); });

  q('#pay').onclick = async () => {
    const phone = q('#phone').value.trim();
    if (phone.replace(/\D/g, '').length < 7) return err('Escribe un teléfono de contacto válido.');
    q('#pay').disabled = true; q('#pay').textContent = 'Creando pedido…';
    try {
      const { order, payment_url } = await api('/orders', { method: 'POST', body: {
        restaurant_id: rest.id, items: Object.values(cart().items).map((i) => ({ product_id: i.id, qty: i.qty })),
        address, lat: pos.lat, lng: pos.lng, phone, notes: q('#notes').value.trim(),
      } });
      paying = true;
      clearCart();
      location.href = payment_url; // Checkout de Wompi
      void order;
    } catch (e) {
      err(e.message); q('#pay').disabled = false; q('#pay').textContent = 'Pagar con Wompi';
    }
  };
  return () => { off(); clearTimeout(timer); map.remove(); };
}
