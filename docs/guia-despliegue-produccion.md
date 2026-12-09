# Guía Paso a Paso — Desarrollo Local y Salida a Producción (**SEM**)

Esta guía está escrita paso a paso para operar **SEM** primero en **local (`localhost`)** y luego desplegarlo en **producción** sobre **Railway** (`backend/` y `frontend/`) + **Supabase Cloud (`sem-prod`)** + **Anthropic Claude** + **Resend**.

> **Regla de seguridad:** Nunca subas archivos `.env` reales a GitHub ni pegues `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY` ni secretos JWT en `frontend/`.

---

## Parte 1 — Cómo correr y probar SEM en tu computadora (Local)

### 1.1 Requisitos ya verificados en tu equipo
- `Node.js v24+` y `npm`
- Proyecto gratuito **`sem-dev`** en Supabase Cloud conectado en `backend/.env`

### 1.2 Arrancar Backend y Frontend en dos terminales

**Terminal 1 — Backend (`http://localhost:4000`):**
```bash
cd "/home/panterita/Proyectos/SEM cerebro/backend"
npm run dev
```
Verifica en tu navegador `http://localhost:4000/health` → debe responder `{"status":"ok","service":"sem-backend","mockAiMode":true}`.

**Terminal 2 — Frontend PWA (`http://localhost:5173`):**
```bash
cd "/home/panterita/Proyectos/SEM cerebro/frontend"
cp -n .env.example .env
npm run dev
```
Abre `http://localhost:5173`:
- `/` → Landing Concierge oficial de **SEM**
- `/g/sem-flagship` → Portada del **Gimnasio Oficial SEM #1**
- `/login`, `/super-admin`, `/empresa`, `/recepcion/pin`, `/entrenador`, `/cliente`

### 1.3 Probar con Claude real en local (opcional, controlado)
Por defecto `MOCK_AI_MODE=true` tiene costo **`$0`**. Cuando quieras probar Claude en vivo:
1. Crea tu cuenta en [console.anthropic.com](https://console.anthropic.com) y genera una API Key (`sk-ant-...`).
2. En `backend/.env`, cambia temporalmente:
   ```env
   MOCK_AI_MODE=false
   ANTHROPIC_API_KEY=sk-ant-...
   ```
3. Reinicia el backend, prueba la generación de rutina / Copiloto bajo demanda / InBody y vuelve a `MOCK_AI_MODE=true` si no deseas consumir tokens mientras desarrollas.

---

## Parte 2 — Salida a Producción (Railway + Supabase `sem-prod`)

> Ejecuta esta parte **únicamente** después de probar y aprobar todo en local (`Fase 8`).

### Paso 1: Crear el proyecto productivo `sem-prod` en Supabase
1. Entra a [supabase.com](https://supabase.com) → **New Project** → Name: **`sem-prod`** → genera una contraseña fuerte distinta a `sem-dev` → elige la región más cercana (`East US`).
2. Copia sus credenciales:
   - **Connect → Transaction pooler (`:6543`)** → `DATABASE_URL`
   - **Connect → Session pooler (`:5432`)** → `DATABASE_DIRECT_URL`
   - **Project Settings → Data API** → `SUPABASE_URL`
   - **Project Settings → API Keys → Secret keys (`sb_secret_...`)** → `SUPABASE_SERVICE_ROLE_KEY`
   - **Project Settings → API Keys → Publishable key (`sb_publishable_...`)** → `SUPABASE_ANON_KEY`

### Paso 2: Generar secretos nuevos exclusivos de producción y llaves Web Push (VAPID)
Ejecuta estos dos comandos en tu terminal (guarda los valores en un gestor de contraseñas; nunca los reutilices de `sem-dev`):

```bash
# 1. Secretos JWT, QR HMAC y adaptador biométrico
node -e "const c=require('crypto'); ['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','QR_HMAC_MASTER_SECRET','BIOMETRIC_ADAPTER_SECRET'].forEach(k=>console.log(k+'='+c.randomBytes(32).toString('hex')))"

# 2. Llaves Web Push (VAPID)
cd "/home/panterita/Proyectos/SEM cerebro/backend" && npx web-push generate-vapid-keys
```

### Paso 3: Crear cuenta de correos transaccionales en Resend
1. Entra a [resend.com](https://resend.com) (plan gratuito: 3,000 correos/mes).
2. Crea una **API Key** → guárdala como `RESEND_API_KEY`.
3. Cuando conectes tu dominio propio (ej. `sem.fit`), verifica los registros DNS (SPF/DKIM) en Resend y fija `RESEND_FROM_EMAIL=no-reply@tudominio.com`.

### Paso 4: Ejecutar migraciones y semillas productivas en `sem-prod`
Desde `backend/` (apuntando temporalmente `DATABASE_DIRECT_URL` a `sem-prod` con `NODE_ENV=production` para que **NO** cargue fixtures de prueba `004_dev_fixtures.js`):

```bash
cd "/home/panterita/Proyectos/SEM cerebro/backend"
NODE_ENV=production DATABASE_DIRECT_URL="postgresql://..." npm run db:migrate
NODE_ENV=production DATABASE_DIRECT_URL="postgresql://..." npm run db:seed
```
Verifica que los 5 buckets existan en `sem-prod` (`Storage → Buckets`: `sem-public-assets` público + 4 privados).

*(Opcional para cargar el rack completo de +1,300 GIFs en `sem-public-assets`: revisa y ejecuta `src/db/seeds/sync-exercise-gifs.js`).*

### Paso 5: Desplegar los 2 servicios en Railway
1. Entra a [railway.com](https://railway.com) → **New Project → Deploy from GitHub repo** → selecciona `samuelellis0723-jpg/SEM` (rama **`main`**).
2. Crea **Servicio 1: `sem-backend`**:
   - **Root Directory:** `backend`
   - **Start Command:** `npm start`
   - **Variables de entorno:**
     - `NODE_ENV=production`
     - `PORT=4000`
     - `MOCK_AI_MODE=false`
     - `MOCK_EMAIL_MODE=false`
     - `DATABASE_URL`, `DATABASE_DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (de **`sem-prod`**)
     - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_HMAC_MASTER_SECRET`, `BIOMETRIC_ADAPTER_SECRET` (nuevos del Paso 2)
     - `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL_SONNET=claude-sonnet-4-5`, `ANTHROPIC_MODEL_HAIKU=claude-haiku-4-5`
     - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
     - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:soporte@sem.fit`
     - `FRONTEND_ORIGIN=https://<tu-frontend>.up.railway.app` *(o tu dominio final)*
     - `PUBLIC_API_URL=https://<tu-backend>.up.railway.app`
   - Genera su dominio público en **Settings → Networking → Generate Domain**.
3. Crea **Servicio 2: `sem-frontend`** (dentro del mismo proyecto Railway → **+ New → GitHub Repo → mismo repo**):
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Start Command:** `npx vite preview --host 0.0.0.0 --port $PORT` *(o servidor estático SPA con fallback a `index.html`)*
   - **Variables de entorno (solo públicas, jamás secretos):**
     - `VITE_API_URL=https://<tu-backend>.up.railway.app`
     - `VITE_SOCKET_URL=https://<tu-backend>.up.railway.app`
   - Genera su dominio público en **Settings → Networking → Generate Domain** y actualiza `FRONTEND_ORIGIN` en `sem-backend` con esa URL exacta.

### Paso 6: Conectar dominio propio (cuando lo compres)
1. En Railway (`sem-frontend` y `sem-backend`) → **Settings → Networking → Custom Domain** (ej. `app.sem.fit` y `api.sem.fit`).
2. Agrega los registros `CNAME` indicados por Railway en tu proveedor DNS (Cloudflare / Namecheap / GoDaddy). Railway emite HTTPS automático (obligatorio para PWA, cámara QR y Web Push).

---

## Parte 3 — Checklist de Smoke Test en Producción (`P-01..P-08`)

Antes de invitar a tu primer gimnasio piloto, confirma:
- [ ] **P-01:** `GET https://<tu-backend>/health` responde `200` con `mockAiMode: false`.
- [ ] **P-02:** `GET https://<tu-backend>/g/sem-flagship/manifest.webmanifest` responde `200` (`application/manifest+json`) y permite instalar la PWA en móvil con HTTPS válido.
- [ ] **P-03:** Login de `PLATFORM_SUPER_ADMIN`, creación de lead en Landing `/` y visualización en Bandeja Concierge.
- [ ] **P-04:** Verificación de cookies `HttpOnly` + `Secure` y `0` errores CORS / Mixed Content en consola.
- [ ] **P-05:** Conexión `wss://` de Socket.io operativa en cola FIFO en sala.
- [ ] **P-06:** Pruebas negativas `403`: Kiosco PIN bloqueado en `/api/v1/company/inbox/anonymous`; cliente en Día 0 bloqueado para ver `ai_proposal` o editar cargas.
- [ ] **P-07:** Buckets privados en `sem-prod` devuelven `400/403` sin firma y abren solo con URL firmada de `60–300 s`.
- [ ] **P-08:** Logs de Railway limpios sin secretos, tokens ni `Notas del cliente`.
