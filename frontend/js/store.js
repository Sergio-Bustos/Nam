// Carrito (un restaurante a la vez), guardado en el navegador
const KEY = 'nam-cart-v1';
const subs = new Set();
let state = { restaurant: null, items: {} };
try { state = JSON.parse(localStorage.getItem(KEY)) || state; } catch { /* vacío */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sin almacenamiento */ } subs.forEach((f) => f(state)); };
export const onCart = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const cart = () => state;
export const cartCount = () => Object.values(state.items).reduce((n, i) => n + i.qty, 0);
export const cartSubtotal = () => Object.values(state.items).reduce((n, i) => n + i.qty * i.price, 0);

export function addItem(restaurant, p) {
  if (state.restaurant && state.restaurant.id !== restaurant.id && cartCount() > 0) return false;
  state.restaurant = { id: restaurant.id, name: restaurant.name, emoji: restaurant.emoji, lat: restaurant.lat, lng: restaurant.lng, min_order: restaurant.min_order };
  const it = state.items[p.id] || { id: p.id, name: p.name, price: p.price, emoji: p.emoji, qty: 0 };
  it.qty += 1;
  state.items[p.id] = it;
  save();
  return true;
}
export function setQty(id, qty) {
  if (qty <= 0) delete state.items[id]; else if (state.items[id]) state.items[id].qty = Math.min(qty, 30);
  if (!Object.keys(state.items).length) state.restaurant = null;
  save();
}
export function clearCart() { state = { restaurant: null, items: {} }; save(); }
