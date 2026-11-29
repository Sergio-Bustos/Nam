import { signInGoogle, signInEmail, signUpEmail, resetPassword, session, refreshProfile } from '../auth.js';
import { esc, toast } from '../ui.js';

const G = `<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>`;

export default function authPage({ root, opts, query, navigate }) {
  const isReg = opts.mode === 'register';
  const next = query.get('next') || '/explorar';
  if (session.user) { navigate(next, true); return; }

  root.innerHTML = `
  <section class="auth">
    <div class="auth-side"><div class="auth-art">🛵</div><h2 class="display sm">${isReg ? 'Crea tu cuenta en un minuto.' : 'Qué bueno verte de nuevo.'}</h2><p>${isReg ? 'Guarda tus direcciones, repite pedidos y sigue tu domicilio en vivo.' : 'Tu próximo antojo está a unos clics.'}</p></div>
    <div class="auth-card">
      <h1 class="h2">${isReg ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      <button class="btn block google" id="g">${G} Continuar con Google</button>
      <div class="or"><span>o con tu correo</span></div>
      <form id="f" novalidate>
        ${isReg ? `<label>Nombre<input name="name" autocomplete="name" required placeholder="Tu nombre"></label>` : ''}
        <label>Correo<input name="email" type="email" autocomplete="email" required placeholder="tu@correo.com"></label>
        <label>Contraseña<input name="password" type="password" autocomplete="${isReg ? 'new-password' : 'current-password'}" required minlength="6" placeholder="Mínimo 6 caracteres"></label>
        <p class="form-err" id="err" role="alert"></p>
        <button class="btn block" id="go">${isReg ? 'Crear cuenta' : 'Entrar'}</button>
      </form>
      ${isReg ? '' : '<button class="link-btn" id="forgot">Olvidé mi contraseña</button>'}
      <p class="muted center small">${isReg ? '¿Ya tienes cuenta? <a href="/login" data-link>Inicia sesión</a>' : '¿Primera vez? <a href="/registro" data-link>Crea tu cuenta</a>'}</p>
    </div>
  </section>`;

  const f = root.querySelector('#f'), err = root.querySelector('#err'), go = root.querySelector('#go');
  const fail = (m) => { err.textContent = m; };
  root.querySelector('#g').onclick = async () => {
    const { error } = await signInGoogle(next);
    if (error) fail('No pudimos abrir Google: ' + error.message);
  };
  const forgot = root.querySelector('#forgot');
  if (forgot) forgot.onclick = async () => {
    const email = f.elements.email.value.trim();
    if (!email) return fail('Escribe tu correo arriba y vuelve a tocar “Olvidé mi contraseña”.');
    const { error } = await resetPassword(email);
    error ? fail(error.message) : toast('Te enviamos un enlace para cambiar tu contraseña.');
  };
  f.onsubmit = async (e) => {
    e.preventDefault(); fail('');
    const email = f.elements.email.value.trim(), password = f.elements.password.value, name = isReg ? f.elements.name.value.trim() : '';
    if (!email || password.length < 6) return fail('Revisa tu correo y una contraseña de mínimo 6 caracteres.');
    if (isReg && !name) return fail('Escribe tu nombre.');
    go.disabled = true; go.textContent = 'Un momento…';
    const { data, error } = isReg ? await signUpEmail(email, password, name) : await signInEmail(email, password);
    go.disabled = false; go.textContent = isReg ? 'Crear cuenta' : 'Entrar';
    if (error) return fail(/Invalid login/i.test(error.message) ? 'Correo o contraseña incorrectos.' : error.message);
    if (isReg && !data.session) {
      f.innerHTML = `<p class="ok-box">¡Casi listo! Te enviamos un correo a <b>${esc(email)}</b>. Confírmalo y vuelve a iniciar sesión.</p>`;
      return;
    }
    try { await refreshProfile(); } catch { /* sigue igual */ }
    navigate(next, true);
  };
}

