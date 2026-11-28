import { api } from '../api.js';
import { createMap, emojiIcon, fit, glideTo, L } from '../map.js';
import { esc, icon, money, toast, empty, loading } from '../ui.js';

export default async function courier({ root }) {
  root.innerHTML = `<div id="cr"><section class="wrap courier-page">
    <h1 class="h1">Panel del repartidor</h1>
    <div class="co-grid"><div class="co-main"><div id="mine"></div><h2 class="h3">Pedidos disponibles</h2><div id="avail">${loading()}</div></div>
    <aside class="co-side"><div class="panel sticky-p"><div id="map" class="map tall"></div><div id="ctl" class="ctl"></div></div></aside></div></section></div>`;
  const q = (s) => root.querySelector(s);
  const map = createMap(q('#map'), [3.4516, -76.532], 13);
  let jobs = { available: [], mine: [] }, active = null, layers = [], rider = null, watchId = null, simTimer = null, sharing = false, lastSent = 0;

  async function load() {
    try { jobs = await api('/courier/jobs'); } catch (e) { q('#avail').innerHTML = empty('No pudimos cargar', e.message); return; }
    paintLists();
    const fresh = active && jobs.mine.find((o) => o.id === active.id);
    if (fresh) { fresh._route = active._route; active = fresh; }
    else active = jobs.mine.find((o) => o.status === 'on_the_way') || jobs.mine[0] || null;
    paintActive();
  }
  const card = (o, mine) => `<article class="job"><div><b>${esc(o.restaurants?.name || 'Restaurante')}</b><div class="muted small">${icon('pin', 14)} Recoger: ${esc(o.restaurants?.address || '')}</div><div class="muted small">${icon('home', 14)} Entregar: ${esc(o.delivery_address)}</div><div class="muted small">${o.distance_km} km · Pedido #${esc(o.code)}</div></div>
    <div class="job-act"><b>${money(o.delivery_fee || 3000)}</b>${mine ? `<button class="btn sm" data-sel="${o.id}">Abrir</button>` : `<button class="btn sm" data-acc="${o.id}">Tomar</button>`}</div></article>`;
  function paintLists() {
    q('#mine').innerHTML = jobs.mine.length ? `<h2 class="h3">Mis entregas</h2>${jobs.mine.map((o) => card(o, true)).join('')}` : '';
    q('#avail').innerHTML = jobs.available.length ? jobs.available.map((o) => card(o, false)).join('') : empty('Sin pedidos por ahora', 'Cuando un restaurante termine un pedido aparecerá aquí.');
  }
  function clearMap() { layers.forEach((l) => map.removeLayer(l)); layers = []; rider = null; }
  async function paintActive() {
    clearMap();
    const ctl = q('#ctl');
    if (!active) { ctl.innerHTML = '<p class="muted small center">Toma un pedido para ver la ruta.</p>'; return; }
    const r = active.restaurants, a = [r.lat, r.lng], b = [active.delivery_lat, active.delivery_lng];
    layers.push(L.marker(a, { icon: emojiIcon('🍽️'), interactive: false }).addTo(map), L.marker(b, { icon: emojiIcon('🏠'), interactive: false }).addTo(map));
    fit(map, [a, b]);
    const rt = await api(`/route?from_lat=${a[0]}&from_lng=${a[1]}&to_lat=${b[0]}&to_lng=${b[1]}`, { auth: false }).catch(() => null);
    if (rt) { active._route = rt.coords; layers.push(L.polyline(rt.coords, { color: '#ff3d6e', weight: 5, opacity: .8 }).addTo(map)); }
    const onWay = active.status === 'on_the_way';
    ctl.innerHTML = `<b>#${esc(active.code)}</b> · ${esc(active.delivery_address)}
      ${onWay ? `<div class="btn-row"><button class="btn sm" id="gps">${sharing ? 'Detener GPS' : 'Compartir mi GPS'}</button><button class="btn ghost sm" id="sim">${simTimer ? 'Detener simulación' : 'Simular recorrido'}</button><button class="btn dark sm" id="done">Marcar entregado</button></div><p class="muted small">Mantén esta pantalla abierta mientras entregas.</p>`
      : `<div class="btn-row"><button class="btn block" id="start">Recogí el pedido · Salir a entregar</button></div>`}`;
    const set = (id, fn) => { const el = q(id); if (el) el.onclick = fn; };
    set('#start', async () => { try { await api(`/courier/orders/${active.id}/status`, { method: 'POST', body: { status: 'on_the_way' } }); toast('¡En camino!'); await load(); } catch (e) { toast(e.message, 'err'); } });
    set('#done', async () => { stopAll(); try { await api(`/courier/orders/${active.id}/status`, { method: 'POST', body: { status: 'delivered' } }); toast('Entrega completada. ¡Buen trabajo!'); active = null; await load(); } catch (e) { toast(e.message, 'err'); } });
    set('#gps', toggleGps);
    set('#sim', toggleSim);
  }

  async function send(lat, lng, heading) {
    if (Date.now() - lastSent < 2500 || !active) return;
    lastSent = Date.now();
    if (!rider) rider = L.marker([lat, lng], { icon: emojiIcon('🛵', 'rider') }).addTo(map); else glideTo(rider, [lat, lng], 800);
    try { await api('/courier/location', { method: 'POST', body: { order_id: active.id, lat, lng, heading } }); } catch (e) { toast(e.message, 'err'); }
  }
  function toggleGps() {
    if (sharing) { stopAll(); return paintActive(); }
    if (!navigator.geolocation) return toast('Tu navegador no permite ubicación.', 'err');
    stopAll(); sharing = true;
    watchId = navigator.geolocation.watchPosition((p) => send(p.coords.latitude, p.coords.longitude, p.coords.heading), () => toast('No pudimos leer tu GPS. Revisa el permiso de ubicación.', 'err'), { enableHighAccuracy: true, maximumAge: 2000 });
    paintActive();
  }
  function toggleSim() {
    if (simTimer) { stopAll(); return paintActive(); }
    const pts = active._route; if (!pts || pts.length < 2) return toast('No hay ruta para simular.', 'err');
    stopAll();
    let i = 0; const stepSize = Math.max(1, Math.floor(pts.length / 60));
    simTimer = setInterval(() => { const p = pts[Math.min(i, pts.length - 1)]; lastSent = 0; send(p[0], p[1]); i += stepSize; if (i >= pts.length + stepSize) { clearInterval(simTimer); simTimer = null; toast('Llegaste al destino. Marca el pedido como entregado.'); paintActive(); } }, 2600);
    paintActive();
  }
  function stopAll() { if (watchId !== null) navigator.geolocation.clearWatch(watchId); watchId = null; clearInterval(simTimer); simTimer = null; sharing = false; }

  root.querySelector('#cr').addEventListener('click', async (e) => {
    const acc = e.target.closest('[data-acc]'), sel = e.target.closest('[data-sel]');
    if (acc) { try { await api(`/courier/orders/${acc.dataset.acc}/accept`, { method: 'POST' }); toast('Pedido tomado'); active = null; await load(); } catch (er) { toast(er.message, 'err'); load(); } }
    if (sel) { active = jobs.mine.find((o) => o.id === sel.dataset.sel); stopAll(); paintActive(); }
  });
  await load();
  const poll = setInterval(() => { if (!sharing && !simTimer) load(); }, 10000);
  return () => { clearInterval(poll); stopAll(); map.remove(); };
}
