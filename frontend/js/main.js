import { initAuth, session, onSession, signOut } from './auth.js';
import { cart, cartCount, cartSubtotal, onCart, setQty, clearCart } from './store.js';
import { $, $$, esc, money, icon, toast, loading } from './ui.js';

const routes = [
  ['/', () => import('./pages/landing.js'), { chrome: 'landing' }],
  ['/login', () => import('./pages/auth.js'), { mode: 'login' }],
  ['/registro', () => import('./pages/auth.js'), { mode: 'register' }],
  ['/explorar', () => import('./pages/explore.js')],
  ['/restaurante/:id', () => import('./pages/restaurant.js')],
  ['/checkout', () => import('./pages/checkout.js'), { auth: true }],
  ['/pedidos', () => import('./pages/orders.js'), { auth: true }],
  ['/pedido/:id', () => import('./pages/order.js'), { auth: true }],
  ['/perfil', () => import('./pages/profile.js'), { auth: true }],
  ['/repartidor', () => import('./pages/courier.js'), { auth: true, roles: ['courier', 'admin'] }],
  ['/cocina', () => import('./pages/kitchen.js'), { auth: true, roles: ['admin'] }],
];
const compiled = routes.map(([p, load, opts = {}]) => {
  const keys = [];
  const re = new RegExp('^' + p.replace(/:([a-z]+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
  return { re, keys, load, opts };
});

const app = $('#app');
let cleanup = null;
let navToken = 0;

export function navigate(path, replace = false) {
  if (path === location.pathname + location.search) return render();
  history[replace ? 'replaceState' : 'pushState']({}, '', path);
  render();
}
window.navigate = navigate;

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
  e.preventDefault();
  closeDrawer();
  navigate(a.getAttribute('href'));
});
addEventListener('popstate', render);

async function render() {
  const token = ++navToken;
  if (cleanup) { try { cleanup(); } catch { /* nada */ } cleanup = null; }
  const path = location.pathname;
  const hit = compiled.map((r) => ({ r, m: path.match(r.re) })).find((x) => x.m);
  document.body.dataset.page = hit ? hit.r.opts.chrome || 'app' : 'app';

  if (!hit) {
    app.innerHTML = `<section class="wrap narrow center"><h1 class="h1">Esta página no existe</h1><p class="muted">Quizá el enlace cambió.</p><p><a class="btn" href="/explorar" data-link>Ir a explorar</a></p></section>`;
    drawChrome();
    return;
  }
  const { r, m } = hit;
  const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));

  if (r.opts.auth && !session.user) {
    history.replaceState({}, '', `/login?next=${encodeURIComponent(path + location.search)}`);
    return render();
  }
  if (r.opts.roles && !r.opts.roles.includes(session.profile?.role)) {
    app.innerHTML = `<section class="wrap narrow center"><h1 class="h1">Zona restringida</h1><p class="muted">Tu cuenta no tiene acceso a esta sección. Pide a un administrador que cambie tu rol.</p><p><a class="btn" href="/explorar" data-link>Volver</a></p></section>`;
    drawChrome();
    return;
  }

  drawChrome();
  app.innerHTML = loading();
  try {
    const mod = await r.load();
    if (token !== navToken) return;
    app.innerHTML = '';
    cleanup = (await mod.default({ root: app, params, query: new URLSearchParams(location.search), opts: r.opts, navigate })) || null;
    if (token !== navToken && cleanup) { cleanup(); cleanup = null; }
  } catch (err) {
    console.error(err);
    app.innerHTML = `<section class="wrap narrow center"><h1 class="h1">Algo salió mal</h1><p class="muted">${esc(err.message)}</p><p><button class="btn" onclick="location.reload()">Reintentar</button></p></section>`;
  }
  if (!location.hash) { scrollTo(0, 0); }
}

/* ───── Barra superior y pie ───── */
function drawChrome() {
  const p = location.pathname;
  const active = (href) => (p === href || (href !== '/' && p.startsWith(href)) ? ' aria-current="page"' : '');
  const role = session.profile?.role;
  const n = cartCount();
  const links = session.user
    ? `<a href="/explorar" data-link${active('/explorar')}>Explorar</a>
       <a href="/pedidos" data-link${active('/pedido')}>Mis pedidos</a>
       ${role === 'courier' || role === 'admin' ? `<a href="/repartidor" data-link${active('/repartidor')}>Repartir</a>` : ''}
       ${role === 'admin' ? `<a href="/cocina" data-link${active('/cocina')}>Cocina</a>` : ''}`
    : `<a href="/explorar" data-link${active('/explorar')}>Explorar</a>`;
  const right = session.user
    ? `<a class="avatar" href="/perfil" data-link aria-label="Mi perfil">${esc((session.profile?.full_name || session.user.email || '?').trim().charAt(0).toUpperCase())}</a>`
    : `<a class="btn ghost sm" href="/login" data-link>Entrar</a><a class="btn sm hide-s" href="/registro" data-link>Crear cuenta</a>`;
  $('#nav').innerHTML = `
    <div class="nav-in">
      <a class="logo" href="/" data-link aria-label="Ñam, inicio"><span class="logo-mark">Ñ</span><span>Ñam</span></a>
      <nav class="nav-links" aria-label="Principal">${links}</nav>
      <div class="nav-right">
        <button class="cart-btn" id="open-cart" aria-label="Abrir carrito (${n})">${icon('bag', 22)}<b class="cart-n" ${n ? '' : 'hidden'}>${n}</b></button>
        ${right}
      </div>
    </div>`;
  $('#open-cart').onclick = openDrawer;
  $('#foot').innerHTML = `<div class="wrap foot-in"><span><b>Ñam</b> · Domicilios de comida</span><span class="muted">© ${new Date().getFullYear()} Ñam. Hecho con cariño.</span></div>`;
}

/* ───── Carrito lateral ───── */
const drawer = $('#drawer');
function openDrawer() { drawCart(); drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); document.body.classList.add('lock'); }
function closeDrawer() { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); document.body.classList.remove('lock'); }
window.openCart = openDrawer;

function drawCart() {
  const c = cart();
  const items = Object.values(c.items);
  const sub = cartSubtotal();
  drawer.innerHTML = `
    <div class="drawer-bg" data-close></div>
    <aside class="drawer-panel" role="dialog" aria-label="Tu carrito">
      <div class="drawer-head"><h2>Tu carrito</h2><button class="icon-btn" data-close aria-label="Cerrar">${icon('x')}</button></div>
      ${items.length ? `
        <p class="muted small">Pides en <b>${esc(c.restaurant?.name)}</b></p>
        <ul class="cart-list">${items.map((i) => `
          <li><span class="cart-emoji">${esc(i.emoji || '🍽️')}</span>
            <div class="grow"><b>${esc(i.name)}</b><div class="muted small">${money(i.price)}</div></div>
            <div class="qty"><button data-dec="${i.id}" aria-label="Quitar uno">${icon('minus', 16)}</button><span>${i.qty}</span><button data-inc="${i.id}" aria-label="Agregar uno">${icon('plus', 16)}</button></div>
          </li>`).join('')}</ul>
        <div class="drawer-foot">
          <div class="row"><span>Subtotal</span><b>${money(sub)}</b></div>
          <p class="muted small">El envío y la tarifa de servicio se calculan al elegir tu dirección.</p>
          <a class="btn block" href="/checkout" data-link>Ir a pagar</a>
          <button class="link-btn" data-clear>Vaciar carrito</button>
        </div>` : `<div class="empty small"><div class="empty-art">🛒</div><h3>Aún no hay nada aquí</h3><p>Agrega algo rico de un restaurante.</p><a class="btn" href="/explorar" data-link>Ver restaurantes</a></div>`}
    </aside>`;
}
drawer.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) return closeDrawer();
  const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
  const c = cart();
  if (inc) setQty(inc.dataset.inc, (c.items[inc.dataset.inc]?.qty || 0) + 1);
  if (dec) setQty(dec.dataset.dec, (c.items[dec.dataset.dec]?.qty || 0) - 1);
  if (e.target.closest('[data-clear]')) clearCart();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
onCart(() => { if (drawer.classList.contains('open')) drawCart(); const n = cartCount(); const b = $('.cart-n'); if (b) { b.textContent = n; b.hidden = !n; } });
onSession(() => { drawChrome(); });

/* ───── Arranque ───── */
(async () => {
  try {
    await initAuth();
  } catch (e) {
    app.innerHTML = `<section class="wrap narrow center"><h1 class="h1">Falta configurar</h1><p class="muted">${esc(e.message)}</p></section>`;
    drawChrome();
    return;
  }
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
export { toast, $$ };
