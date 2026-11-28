import { api } from '../api.js';
import { esc, money, fmtDate, STATUS, toast, empty, loading } from '../ui.js';

const NEXT = { paid: 'Empezar a preparar', preparing: 'Marcar listo para recoger' };

export default async function kitchen({ root }) {
  root.innerHTML = `<div id="kt"><section class="wrap narrow"><h1 class="h1">Cocina</h1><p class="muted">Pedidos pagados. Avanza cada uno hasta dejarlo listo para el repartidor.</p><div id="l">${loading()}</div></section></div>`;
  const l = root.querySelector('#l');
  async function load() {
    try {
      const { orders } = await api('/admin/orders');
      l.innerHTML = orders.length ? orders.map((o) => `<article class="job"><div><b>#${esc(o.code)} · ${esc(o.restaurants?.name || '')}</b>
        <div class="muted small">${fmtDate(o.created_at)} · ${money(o.total)}</div><span class="st st-${o.status}">${STATUS[o.status]?.label}</span></div>
        <div class="job-act">${NEXT[o.status] ? `<button class="btn sm" data-adv="${o.id}">${NEXT[o.status]}</button>` : ''}</div></article>`).join('')
        : empty('Sin pedidos activos', 'Los nuevos pedidos pagados aparecerán aquí solos.');
    } catch (e) { l.innerHTML = empty('Error', e.message); }
  }
  root.querySelector('#kt').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-adv]'); if (!b) return;
    b.disabled = true;
    try { await api(`/admin/orders/${b.dataset.adv}/advance`, { method: 'POST' }); await load(); } catch (er) { toast(er.message, 'err'); b.disabled = false; }
  });
  await load();
  const t = setInterval(load, 8000);
  return () => clearInterval(t);
}
