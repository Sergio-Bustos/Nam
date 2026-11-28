import { api } from '../api.js';
import { art, esc, icon, money, empty, loading, toast } from '../ui.js';

const CUISINES = [['todos', '✨ Todo'], ['parrilla', '🥩 Parrilla'], ['pizza', '🍕 Pizza'], ['hamburguesas', '🍔 Burgers'], ['sushi', '🍣 Sushi'], ['colombiana', '🥥 Colombiana'], ['postres', '🍰 Postres']];

export default async function explore({ root }) {
  let cuisine = 'todos', q = '', timer;
  root.innerHTML = `
  <section class="wrap">
    <div class="explore-head">
      <h1 class="h1">¿Qué se te antoja hoy?</h1>
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="Busca un restaurante o plato" aria-label="Buscar"></label>
    </div>
    <div class="chips" role="tablist">${CUISINES.map(([k, l]) => `<button class="chip${k === 'todos' ? ' on' : ''}" data-c="${k}">${l}</button>`).join('')}</div>
    <div id="list" class="cards">${loading()}</div>
  </section>`;
  const list = root.querySelector('#list');

  async function load() {
    list.innerHTML = loading();
    try {
      const { restaurants } = await api(`/restaurants?cuisine=${encodeURIComponent(cuisine)}&q=${encodeURIComponent(q)}`, { auth: false });
      list.innerHTML = restaurants.length ? restaurants.map(card).join('') : empty('No encontramos nada', 'Prueba con otra búsqueda o categoría.');
    } catch (e) { list.innerHTML = empty('No pudimos cargar los restaurantes', e.message); toast(e.message, 'err'); }
  }
  root.querySelector('.chips').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    cuisine = b.dataset.c;
    root.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    load();
  };
  root.querySelector('#q').oninput = (e) => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); load(); }, 350); };
  load();
}

function card(r) {
  return `<a class="rcard${r.is_open ? '' : ' closed'}" href="/restaurante/${esc(r.id)}" data-link>
    ${art(r, 'wide')}
    ${r.is_open ? '' : '<span class="tag-closed">Cerrado</span>'}
    <div class="rcard-body">
      <div class="rcard-top"><h3>${esc(r.name)}</h3><span class="rate">${icon('star', 14)} ${Number(r.rating).toFixed(1)}</span></div>
      <p class="muted clamp">${esc(r.description)}</p>
      <div class="meta"><span>${icon('clock', 15)} ${r.eta_min}–${r.eta_max} min</span><span>Mín. ${money(r.min_order)}</span></div>
    </div></a>`;
}
