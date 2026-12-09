# SEM · Plataforma Web & PWA

Repositorio oficial de **SEM** (fundado por **Samuel**). Plataforma Web Responsive + App Móvil Instalable (PWA) bilingüe (`ES / EN`) para Gimnasios B2B / Cadenas Multi-Sede, Entrenadores Personales Independientes y Consola Super-Admin.

## Estructura del proyecto

| Carpeta / Archivo | Qué es y qué contiene |
|---|---|
| [`frontend/`](frontend/) | **Aplicación web y PWA** (React 19 + Vite + React Router + Tailwind CSS v4 + `vite-plugin-pwa` + IndexedDB offline-first). Incluye las 5 interfaces, Privacidad/Términos (Ley N.° 8968), Recuperación de contraseña, Panel RAG Científico y tipo de cambio BCCR. |
| [`backend/`](backend/) | **API REST y Tiempo Real** (Node.js + Express 5 en capas `config/models/controllers/routes/middlewares/services/tests` + Socket.io + Web Push VAPID + Auth JWT con revocación persistente + 9 Agentes IA con Anthropic Claude + API BCCR + 10 migraciones SQL/RLS y 4 semillas para PostgreSQL/Supabase). |
| [`n8n/`](n8n/) | **3 workflows de n8n exportados en `.json`** (Agente Investigador Científico hacia Google Drive MD/JSON + RAG, Concierge Lead Intake HMAC fail-closed y Alertas diarias de retención/gracia) con [guía de configuración](n8n/README.md). |
| [`interfaces/`](interfaces/) | **5 prototipos HTML visuales aprobados** (`cliente`, `entrenador-web`, `entrenador-movil-pwa`, `empresa-recepcion` y `super-admin`) en escritorio y móvil. |
| [`docs/`](docs/) | **Documentación técnica:** [Guía de despliegue](docs/guia-despliegue-produccion.md), [9 Agentes de IA](docs/agentes-ia.md), [APIs Externas](docs/apis-externas.md), [Diagrama ER](docs/base-de-datos/diagrama-er.md) y [Diccionario de Datos](docs/base-de-datos/diccionario-de-datos.md). |
| [`cerebro/`](cerebro/) | **Bóveda documental Obsidian** con reglas funcionales, biomecánicas, Libro de Marca (`brand-book/SEM-Libro-de-Marca.pdf` con HEX/RGB/CMYK) y `scripts/validar.py`. |

## Variables de entorno

Copia `backend/.env.example` → `backend/.env` y `frontend/.env.example` → `frontend/.env` (nunca subas `.env` reales).

| Variable | Ubicación | Propósito |
|---|---|---|
| `NODE_ENV`, `PORT`, `FRONTEND_ORIGIN`, `PUBLIC_API_URL` | `backend/.env` | Configuración HTTP, CORS restringido y URLs públicas. |
| `DATABASE_URL`, `DATABASE_DIRECT_URL`, `DATABASE_SSL_CA` | `backend/.env` | Conexión PostgreSQL / Supabase (pooler `:6543` y directa `:5432`). |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | `backend/.env` | Storage privado (Signed URLs 60–300 s) y proyecto Supabase. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_HMAC_MASTER_SECRET`, `BIOMETRIC_ADAPTER_SECRET` | `backend/.env` | Secretos criptográficos (obligatorios en producción). |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL_SONNET`, `ANTHROPIC_MODEL_HAIKU`, `MOCK_AI_MODE`, `AI_DAILY_TENANT_LIMIT` | `backend/.env` | Los 9 agentes de IA (fijar `MOCK_AI_MODE=false` para demo live). |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `MOCK_EMAIL_MODE` | `backend/.env` | Correos transaccionales reales (invitaciones, recuperación y baja Ley 8968). |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `backend/.env` | Notificaciones Web Push PWA. |
| `N8N_SERVICE_API_KEY`, `N8N_WEBHOOK_SECRET`, `N8N_CONCIERGE_WEBHOOK_URL` | `backend/.env` | Integración fail-closed y webhooks firmados con n8n. |
| `VITE_API_URL`, `VITE_SOCKET_URL` | `frontend/.env` | URLs públicas del backend (jamás secretos). |

## Instalación, base de datos y arranque local

```bash
# 1. Instalar dependencias
cd backend && npm install
cd ../frontend && npm install

# 2. Aplicar migraciones (0001..0010) y cargar semillas
cd ../backend && npm run db:migrate && npm run db:seed

# 3. Arrancar Backend (http://localhost:4000) y Frontend (http://localhost:5173)
cd backend && npm run dev
cd frontend && npm run dev
```

## Verificación de pruebas y bóveda (comando único por capa)

```bash
cd backend && npx jest --runInBand --testPathIgnorePatterns=rls.integration.test.js
cd frontend && npm test && npm run build
python3 cerebro/scripts/validar.py
```
