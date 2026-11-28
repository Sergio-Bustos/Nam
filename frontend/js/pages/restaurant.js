import { api } from '../api.js';
import { addItem, cart, cartCount, onCart } from '../store.js';
import { art, esc, icon, money, toast, loading } from '../ui.js';

export default async function restaurant({ root, params }) {
  let data;
  try { data = await api(`/restaurants/${params.id}`, { auth: false }); }
  catch (e) { root.innerHTML = `<section class="wrap narrow center"><h1 class="h1">${esc(e.message)}</h1><a class="btn" href="/explorar" data-link>Volver</a></section>`; return; }
  const { restaurant: r, products } = data;
  const cats = [...new Set(products.map((p) => p.category))];

  root.innerHTML = `<div id="rp">
  <section class="rest-hero">
    <div class="wrap rest-hero-in">
      ${art(r, 'avatar')}
      <div>
        <a class="back" href="/explorar" data-link>← Restaurantes</a>
        <h1 class="h1">${esc(r.name)}</h1>
        <p class="muted">${esc(r.description)}</p>
        <div class="meta big"><span class="rate">${icon('star', 15)} ${Number(r.rating).toFixed(1)}</span><span>${icon('clock', 15)} ${r.eta_min}–${r.eta_max} min</span><span>${icon('pin', 15)} ${esc(r.address || '')}</span><span>Mínimo ${money(r.min_order)}</span></div>
        ${r.is_open ? '' : '<p class="warn-box">Este restaurante está cerrado ahora mismo.</p>'}
      </div>
    </div>
  </section>
  <section class="wrap menu">
    <div class="chips sticky">${cats.map((c) => `<a class="chip" href="#cat-${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}</div>
    ${cats.map((c) => `<h2 class="h3" id="cat-${encodeURIComponent(c)}">${esc(c)}</h2><div class="prods">${products.filter((p) => p.category === c).map(prod).join('')}</div>`).join('')}
  </section>
  <div class="cart-bar" id="bar" hidden></div></div>`;
  const page = root.querySelector('#rp');

  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const p = products.find((x) => x.id === b.dataset.add);
    if (!r.is_open) return toast('Este restaurante está cerrado.', 'err');
    if (!addItem(r, p)) {
      if (confirm(`Tu carrito tiene productos de ${cart().restaurant.name}. ¿Vaciarlo para pedir en ${r.name}?`)) {
        import('../store.js').then((s) => { s.clearCart(); s.addItem(r, p); });
      }
      return;
    }
    toast(`${p.name} agregado`);
  });

  const bar = root.querySelector('#bar');
  const paint = () => {
    const c = cart(), n = cartCount();
    bar.hidden = !n || c.restaurant?.id !== r.id;
    if (!bar.hidden) bar.innerHTML = `<button class="btn lg block" onclick="openCart()">${icon('bag')} Ver carrito · ${n} ${n === 1 ? 'producto' : 'productos'}</button>`;
  };
  paint();
  return onCart(paint);
}

function prod(p) {
  return `<article class="prod">
    <div class="prod-info">
      <h3>${esc(p.name)}${p.popular ? ' <span class="badge">Popular</span>' : ''}</h3>
      <p class="muted clamp">${esc(p.description)}</p>
      <b class="price">${money(p.price)}</b>
    </div>
    <div class="prod-side">${art(p, 'sq')}<button class="add" data-add="${esc(p.id)}" aria-label="Agregar ${esc(p.name)}">${icon('plus', 20)}</button></div>
  </article>`;
}
