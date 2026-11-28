import { api } from '../api.js';
import { esc, money, fmtDate, STATUS, empty, loading } from '../ui.js';

export default async function orders({ root }) {
  root.innerHTML = `<section class="wrap narrow"><h1 class="h1">Mis pedidos</h1><div id="l">${loading()}</div></section>`;
  const l = root.querySelector('#l');
  try {
    const { orders: rows } = await api('/orders');
    l.innerHTML = rows.length ? `<div class="olist">${rows.map((o) => `
      <a class="ocard" href="/pedido/${o.id}" data-link>
        <div class="ocard-top"><b>${esc(o.restaurants?.name || 'Pedido')}</b><span class="st st-${o.status}">${STATUS[o.status]?.label || o.status}</span></div>
        <div class="muted small">#${esc(o.code)} · ${fmtDate(o.created_at)}</div>
        <div class="ocard-bot"><span class="muted small">${esc(o.delivery_address)}</span><b>${money(o.total)}</b></div>
      </a>`).join('')}</div>` : empty('Todavía no has pedido', 'Cuando hagas tu primer pedido aparecerá aquí.', '<a class="btn" href="/explorar" data-link>Explorar</a>');
  } catch (e) { l.innerHTML = empty('No pudimos cargar tus pedidos', e.message); }
}
