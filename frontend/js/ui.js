// Utilidades de interfaz compartidas
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const HUES = { parrilla: 14, pizza: 6, hamburguesas: 38, sushi: 340, colombiana: 150, postres: 320 };
export function art(item, size = '') {
  const h = HUES[item.cuisine] ?? ((item.name || 'x').length * 37) % 360;
  if (item.image_url) return `<div class="art ${size}"><img src="${esc(item.image_url)}" alt="" loading="lazy"></div>`;
  return `<div class="art ${size}" style="--h:${h}"><span>${esc(item.emoji || '🍽️')}</span></div>`;
}

export const ICONS = {
  bag: '<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16 9 8h4l3 8M9 8H7M13 8l-2 8"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

export function toast(msg, kind = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3800);
}

export const STATUS = {
  pending_payment: { label: 'Esperando pago', step: 0 },
  paid: { label: 'Pago recibido', step: 1 },
  preparing: { label: 'Preparando', step: 2 },
  ready: { label: 'Listo, buscando repartidor', step: 3 },
  on_the_way: { label: 'En camino', step: 4 },
  delivered: { label: 'Entregado', step: 5 },
  cancelled: { label: 'Cancelado', step: -1 },
};
export const STEPS = ['Pedido creado', 'Pago recibido', 'Preparando', 'Listo para recoger', 'En camino', 'Entregado'];

export function fmtDate(iso) {
  try { return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)); } catch { return ''; }
}

export function loading(label = 'Cargando…') { return `<div class="loading"><span class="spin"></span>${esc(label)}</div>`; }
export function empty(title, text, action = '') { return `<div class="empty"><div class="empty-art">🍽️</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`; }
