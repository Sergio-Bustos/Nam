# Ñam · Domicilios de comida (E-commerce fullstack)

Pide comida, paga con **Wompi**, y sigue al repartidor en el **mapa en tiempo real**.

| Capa | Tecnología |
|---|---|
| Frontend | HTML + CSS + JavaScript moderno (módulos ES, sin build), Leaflet, PWA instalable |
| Backend | **Python + Flask** (API REST) |
| Base de datos / Auth / Realtime | **Supabase** (Postgres, Google OAuth, Realtime) |
| Pagos | **Wompi** (tarjeta, PSE, Nequi) con firma de integridad y webhook verificado |
| Mapas y rutas | OpenStreetMap (Leaflet) + OSRM / OpenRouteService |
| Direcciones | Nominatim (OpenStreetMap) |
| Correos | Resend (estado del pedido) |
| Despliegue | Frontend en **Cloudflare Pages** · API Flask en **Render** |

```
nam/
├─ backend/        API Flask (app.py, core.py, services.py, routes/)
├─ frontend/       Sitio estático (index.html, css/, js/, assets/)
├─ functions/      Función de Cloudflare Pages que reenvía /api/* a Render
├─ supabase/       schema.sql · seed.sql · make_roles.sql
└─ render.yaml     Configuración de Render
```

**Roles:** `customer` (cliente), `courier` (repartidor), `admin` (cocina). Todo el que se registra es cliente; tú cambias roles con `supabase/make_roles.sql`.

**Flujo de un pedido:** el cliente paga → *Pago recibido* → la cocina lo prepara (`/cocina`) → queda *Listo* → un repartidor lo toma (`/repartidor`), sale y comparte su GPS → el cliente lo ve moverse en `/pedido/ID` → *Entregado*.

---

## 1) Supabase (base de datos y login)

1. Entra a https://supabase.com → **New project** (guarda la contraseña de la base).
2. **SQL Editor → New query**: pega y ejecuta, en este orden, `supabase/schema.sql` y luego `supabase/seed.sql` (datos de ejemplo en Cali; cambia las coordenadas por tu ciudad si quieres).
3. **Project Settings → API**: copia
   - `Project URL` → `SUPABASE_URL`
   - `anon public` → `SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_KEY` (**secreta**: solo en el servidor, nunca en el frontend ni en GitHub).
4. **Authentication → Providers → Email**: para pruebas rápidas puedes desactivar *Confirm email*; en producción déjalo activo.
5. **Authentication → URL Configuration**:
   - *Site URL*: `http://localhost:5000` (luego tu dominio real).
   - *Redirect URLs*: agrega `http://localhost:5000/**` y `https://TU-APP.pages.dev/**` (y tu dominio propio si lo tienes).
6. **Realtime**: el `schema.sql` ya activa Realtime para `orders` y `courier_locations`. Verifícalo en *Database → Replication*.

## 2) Inicio de sesión con Google

1. https://console.cloud.google.com → crea un proyecto.
2. **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo *Externo*, nombre “Ñam”, tu correo. Agrega tu correo como usuario de prueba.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**.
   - *Orígenes autorizados de JavaScript*: `http://localhost:5000` y `https://TU-APP.pages.dev`.
   - *URI de redireccionamiento autorizados*: `https://TU-PROYECTO.supabase.co/auth/v1/callback` (aparece en Supabase → Authentication → Providers → Google).
4. Copia **Client ID** y **Client secret**.
5. Supabase → **Authentication → Providers → Google**: actívalo y pega ambos valores.

No necesitas variables de Google en el backend: el login lo maneja Supabase.

## 3) Wompi (pagos)

1. Crea tu cuenta en https://comercios.wompi.co y entra al modo **Sandbox** (pruebas).
2. **Desarrolladores → Llaves**: copia
   - Llave pública `pub_test_…` → `WOMPI_PUBLIC_KEY`
   - Llave privada `prv_test_…` → `WOMPI_PRIVATE_KEY`
   - *Secreto de integridad* `test_integrity_…` → `WOMPI_INTEGRITY_SECRET`
   - *Secreto de eventos* `test_events_…` → `WOMPI_EVENTS_SECRET`
3. **Desarrolladores → Seguimiento de transacciones → URL de eventos**: `https://TU-APP.pages.dev/api/payments/wompi/webhook`.
   (En local el webhook no llega; no pasa nada: al volver de Wompi la app confirma el pago sola consultando a Wompi.)
4. Pruebas: usa las tarjetas y números de prueba de https://docs.wompi.co/docs/colombia/datos-de-prueba-en-sandbox/ (hay tarjetas que aprueban, otras que rechazan, y Nequi/PSE simulados).
5. Para cobrar de verdad: pasa a producción, cambia las 4 llaves por las de producción y `WOMPI_ENV=production`.

## 4) Correos (opcional) y rutas

- **Resend** (https://resend.com): crea una API key → `RESEND_API_KEY`. Sin dominio verificado solo puedes enviar a tu propio correo (con `onboarding@resend.dev`). Verifica tu dominio para escribirle a cualquiera. Si dejas la clave vacía, la app funciona igual, sin correos.
- **OpenRouteService** (opcional, https://openrouteservice.org): clave gratuita → `OPENROUTE_API_KEY`. Sin ella usa OSRM público.
- **Direcciones/mapa**: Nominatim y las teselas de OpenStreetMap son gratuitos pero tienen límites de uso razonable. Si tu tráfico crece, cambia a MapTiler/Stadia/Mapbox (se cambia la URL de teselas en `frontend/js/map.js` y el geocodificador en `backend/services.py`). Pon un correo real en `GEOCODER_USER_AGENT`.

## 5) Correr en tu computador

Requisitos: Python 3.11+.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env
# edita .env con tus claves (ver secciones 1, 3 y 4)
python app.py
```

Abre **http://localhost:5000**. Flask sirve la API y también el frontend.

**Probar todo el flujo:**
1. Regístrate (correo o Google) y haz un pedido → pagas en Wompi sandbox.
2. Hazte administrador y repartidor: regístrate con dos cuentas (o usa dos navegadores), abre `supabase/make_roles.sql`, cambia los correos y ejecútalo en Supabase.
3. Como **admin** entra a `/cocina` y avanza el pedido: *Empezar a preparar → Listo*.
4. Como **repartidor** entra a `/repartidor`, toma el pedido, toca *Salir a entregar* y luego *Simular recorrido* (mueve la moto por la ruta real) o *Compartir mi GPS* desde el celular.
5. Como **cliente**, abre `/pedido/ID`: verás la moto moverse y el tiempo de llegada actualizarse.

Sin cuenta de Wompi aún: pon `DEV_MODE=1` en `.env`; en un pedido sin pagar aparece el botón “Simular pago (pruebas)”. **Nunca** lo dejes en producción.

## 6) Desplegar la API en Render

1. Sube el proyecto a un repositorio de GitHub (el `.gitignore` ya excluye `.env`).
2. https://render.com → **New → Blueprint** y elige tu repo (usa `render.yaml`), o **New → Web Service** con:
   - *Root Directory*: `backend`
   - *Build*: `pip install -r requirements.txt`
   - *Start*: `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 60`
3. En **Environment** carga todas las variables de `backend/.env.example` con valores reales. En producción:
   - `PUBLIC_SITE_URL=https://TU-APP.pages.dev`
   - `ALLOWED_ORIGINS=https://TU-APP.pages.dev`
   - `DEV_MODE=0`
4. Cuando termine, prueba `https://TU-API.onrender.com/api/health` (debe responder `{"ok":true,...}`).
   El plan gratis “duerme” tras 15 min sin uso: la primera visita tarda ~30 s. Para producción real usa un plan de pago.

## 7) Desplegar el frontend en Cloudflare Pages

1. https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** y elige el mismo repo.
2. Configuración de build:
   - *Framework preset*: **None**
   - *Build command*: *(vacío)*
   - *Build output directory*: `frontend`
   - *Root directory*: *(raíz del repo, déjalo vacío)*
3. **Settings → Variables and Secrets** → agrega `API_ORIGIN` = `https://TU-API.onrender.com` (sin barra final). La carpeta `functions/` reenvía todo `/api/*` a Render, así que el navegador usa un solo dominio (sin problemas de CORS) y el webhook de Wompi funciona.
4. **Deploy**. Cloudflare te da `https://TU-APP.pages.dev`.
5. Vuelve a Supabase (*Redirect URLs*), Google (*orígenes autorizados*), Wompi (*URL de eventos*) y Render (`PUBLIC_SITE_URL`, `ALLOWED_ORIGINS`) y pon esa URL.
6. **Dominio propio** (opcional): Pages → *Custom domains*. Actualiza las mismas 4 configuraciones con el dominio nuevo.

## 8) Instalar como app (PWA)

En el celular, abre el sitio en Chrome/Safari → *Agregar a la pantalla de inicio*. Funciona a pantalla completa con el ícono de Ñam.

## 9) Personalizar

- **Nombre, colores, tipografías:** `frontend/css/styles.css` (variables al inicio) y `frontend/index.html`.
- **Restaurantes y productos:** edítalos en Supabase → *Table Editor* (`restaurants`, `products`). Para fotos reales, pega la URL en `image_url`; sin foto se muestra el emoji.
- **Tarifas y zona de entrega:** variables `DELIVERY_*`, `SERVICE_FEE_PCT`, `MAX_DELIVERY_KM` del `.env`.
- **Ciudad:** `STORE_CITY_BIAS` (sesga las búsquedas de direcciones) y las coordenadas de `restaurants`.

## Seguridad (ya incluido)

- Los precios y totales se calculan **en el servidor** con los datos de la base; el navegador no puede alterarlos.
- La firma de integridad de Wompi se genera en el servidor, y el webhook se rechaza si el checksum no coincide; además se verifica que el monto coincida con el pedido.
- Autenticación: el servidor valida cada token de Supabase; los roles se leen de la base.
- RLS activado en todas las tablas; la `service_role` nunca llega al navegador.
- Un pedido solo puede ser tomado por un repartidor a la vez (actualización condicional).

## Problemas comunes

| Síntoma | Causa probable |
|---|---|
| “Falta configurar Supabase” | `.env` sin `SUPABASE_URL` / `SUPABASE_ANON_KEY`, o no reiniciaste Flask |
| Google dice `redirect_uri_mismatch` | Falta la URI `https://….supabase.co/auth/v1/callback` en Google Cloud |
| Tras iniciar con Google vuelve al login | *Redirect URLs* de Supabase no incluye tu dominio |
| El pago queda “Esperando pago” | Aún no vuelves de Wompi, o el webhook no apunta a tu dominio; abre el pedido: confirma solo |
| `/api/...` da 500 en Cloudflare | Falta la variable `API_ORIGIN` |
| El mapa no mueve la moto | El repartidor no tocó *Salir a entregar* + *GPS/Simular*; revisa que Realtime esté activo |
| Nominatim no encuentra una dirección | Toca el mapa para fijar el punto a mano |
