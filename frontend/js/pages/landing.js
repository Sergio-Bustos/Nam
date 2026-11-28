import { icon } from '../ui.js';
import { session } from '../auth.js';

export default function landing({ root }) {
  const go = session.user ? '/explorar' : '/registro';
  root.innerHTML = `
  <section class="hero">
    <div class="wrap hero-in">
      <div class="hero-copy">
        <p class="pill">Cali · Domicilios en 30 min</p>
        <h1 class="display">Lo que se te antoja, <span class="mark">ya va en camino.</span></h1>
        <p class="lead">Pide en tus restaurantes favoritos, paga seguro y mira a tu repartidor moverse por el mapa, calle por calle.</p>
        <div class="cta">
          <a class="btn lg" href="${go}" data-link>Pedir ahora ${icon('arrow', 20)}</a>
          <a class="btn lg ghost" href="/explorar" data-link>Ver restaurantes</a>
        </div>
        <ul class="hero-facts"><li><b>4.8</b> calificación media</li><li><b>0 $</b> envío desde $80.000</li><li><b>PSE · Nequi · Tarjeta</b></li></ul>
      </div>
      <div class="hero-map" aria-hidden="true">
        <svg viewBox="0 0 420 460" class="map-art">
          <defs><pattern id="g" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M42 0H0V42" fill="none" stroke="#17120e" stroke-opacity=".08"/></pattern></defs>
          <rect width="420" height="460" rx="36" fill="#fff8e4"/><rect width="420" height="460" rx="36" fill="url(#g)"/>
          <path d="M-10 330C80 330 90 240 170 240S250 330 330 300 380 130 440 120" stroke="#17120e" stroke-opacity=".10" stroke-width="26" fill="none" stroke-linecap="round"/>
          <path id="ruta" d="M70 380C110 300 130 200 210 190S300 250 340 120" stroke="#ff3d6e" stroke-width="6" stroke-dasharray="2 12" stroke-linecap="round" fill="none"/>
          <g class="pin-a"><circle cx="70" cy="380" r="22" fill="#17120e"/><text x="70" y="388" text-anchor="middle" font-size="22">🍕</text></g>
          <g class="pin-b"><circle cx="340" cy="120" r="22" fill="#ff3d6e"/><text x="340" y="128" text-anchor="middle" font-size="22">🏠</text></g>
          <g class="rider"><circle r="26" fill="#ffb81c" stroke="#17120e" stroke-width="4"/><text y="9" text-anchor="middle" font-size="26">🛵</text>
            <animateMotion dur="9s" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;0.85;1" calcMode="linear"><mpath href="#ruta"/></animateMotion></g>
        </svg>
        <div class="map-card"><span class="dot"></span><div><b>Carlos va hacia ti</b><small>Llega en 8 min · 1,9 km</small></div></div>
      </div>
    </div>
  </section>

  <section class="wrap sec">
    <h2 class="h2">Pedir es fácil. Esperar, ahora, es entretenido.</h2>
    <div class="grid3">
      <article class="feat"><div class="feat-n">🍳</div><h3>Elige tu antojo</h3><p>Parrilla, pizza, sushi, comida del Pacífico y postres. Todo en un solo carrito.</p></article>
      <article class="feat"><div class="feat-n">🔒</div><h3>Paga sin miedo</h3><p>Pagos protegidos con Wompi: tarjeta, PSE o Nequi. Tus datos nunca pasan por nosotros.</p></article>
      <article class="feat"><div class="feat-n">📍</div><h3>Míralo llegar</h3><p>Seguimiento del repartidor en el mapa en tiempo real, con tiempo estimado de llegada.</p></article>
    </div>
  </section>

  <section class="wrap sec">
    <div class="band">
      <div><h2 class="h2">¿Tienes moto o bicicleta?</h2><p class="lead">Reparte con Ñam, elige tus pedidos y gana por cada entrega.</p></div>
      <a class="btn lg dark" href="/registro" data-link>Quiero repartir</a>
    </div>
  </section>`;
}
