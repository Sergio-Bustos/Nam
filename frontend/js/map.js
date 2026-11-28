// Ayudantes de Leaflet (mapa base OpenStreetMap)
const L = window.L;

export function createMap(el, center = [3.4516, -76.532], zoom = 14) {
  const map = L.map(el, { zoomControl: false, attributionControl: true }).setView(center, zoom);
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  return map;
}

export function emojiIcon(emoji, cls = '') {
  return L.divIcon({ className: `emoji-pin ${cls}`, html: `<span>${emoji}</span>`, iconSize: [44, 44], iconAnchor: [22, 22] });
}

// Mueve un marcador suavemente hasta una nueva posición
export function glideTo(marker, to, ms = 1200) {
  const from = marker.getLatLng();
  const t0 = performance.now();
  cancelAnimationFrame(marker._raf);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    marker.setLatLng([from.lat + (to[0] - from.lat) * e, from.lng + (to[1] - from.lng) * e]);
    if (k < 1) marker._raf = requestAnimationFrame(step);
  };
  marker._raf = requestAnimationFrame(step);
}

export const fit = (map, pts) => pts.length && map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 16 });
export { L };
