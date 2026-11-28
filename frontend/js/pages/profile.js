import { sb, session, signOut, refreshProfile } from '../auth.js';
import { esc, toast } from '../ui.js';

const ROLES = { customer: 'Cliente', courier: 'Repartidor', admin: 'Administrador' };

export default function profile({ root, navigate }) {
  const p = session.profile || {};
  root.innerHTML = `<section class="wrap narrow"><h1 class="h1">Mi perfil</h1>
    <div class="panel"><div class="courier"><div class="avatar big">${esc((p.full_name || session.user.email || '?').charAt(0).toUpperCase())}</div><div><b>${esc(p.full_name || '')}</b><br><span class="muted small">${esc(session.user.email || '')} · ${ROLES[p.role] || 'Cliente'}</span></div></div>
    <form id="f"><label>Nombre<input name="name" value="${esc(p.full_name || '')}" required></label>
    <label>Teléfono<input name="phone" type="tel" value="${esc(p.phone || '')}" placeholder="300 123 4567"></label>
    <button class="btn">Guardar cambios</button></form></div>
    <div class="panel"><h2 class="h3">Sesión</h2><button class="btn ghost" id="out">Cerrar sesión</button></div></section>`;
  root.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const { error } = await sb.from('profiles').update({ full_name: f.name.value.trim(), phone: f.phone.value.trim() }).eq('id', session.user.id);
    if (error) return toast('No se pudo guardar: ' + error.message, 'err');
    await refreshProfile(); toast('Perfil actualizado');
  };
  root.querySelector('#out').onclick = async () => { await signOut(); navigate('/', true); };
}
