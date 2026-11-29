// Autenticación con Supabase (correo/contraseña y Google)
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

export let sb = null;
export let appConfig = {};
export const session = { user: null, profile: null };
const listeners = new Set();
export const onSession = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((f) => f(session));

async function loadProfile() {
  if (!session.user) { session.profile = null; return; }
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  session.profile = data || { id: session.user.id, role: 'customer', full_name: session.user.email };
}

export async function initAuth() {
  appConfig = await fetch('/api/config').then((r) => r.json());
  if (!appConfig.supabaseUrl || !appConfig.supabaseAnonKey) throw new Error('Falta configurar Supabase en el backend (.env).');
  sb = createClient(appConfig.supabaseUrl, appConfig.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const { data } = await sb.auth.getSession();
  session.user = data.session?.user ?? null;
  await loadProfile();
  // OJO: dentro de este callback NO se debe hacer `await` de llamadas a Supabase (se bloquea el login).
  // Por eso el perfil se carga fuera del callback, con setTimeout.
  sb.auth.onAuthStateChange((_event, s) => {
    const changed = (s?.user?.id ?? null) !== (session.user?.id ?? null);
    session.user = s?.user ?? null;
    if (changed) setTimeout(() => loadProfile().then(emit).catch(emit), 0);
  });
}

export async function getToken() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

export const signInGoogle = (next = '/explorar') =>
  sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + next } });
export const signInEmail = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signUpEmail = (email, password, full_name) =>
  sb.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: location.origin + '/explorar' } });
export const resetPassword = (email) => sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/perfil' });
export async function signOut() { await sb.auth.signOut(); session.user = null; session.profile = null; emit(); }
export async function refreshProfile() { await loadProfile(); emit(); }
