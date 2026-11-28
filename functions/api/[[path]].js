// Cloudflare Pages Function: reenvía /api/* al backend Flask (Render).
// Define la variable API_ORIGIN en Pages → Settings → Variables (ej. https://nam-api.onrender.com)
export async function onRequest({ request, env }) {
  if (!env.API_ORIGIN) return new Response(JSON.stringify({ error: 'Falta API_ORIGIN en Cloudflare Pages.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.API_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete('host');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
  return fetch(new Request(target, init));
}
