# SEM · Plataforma Web & PWA

Repositorio oficial de **SEM** (fundado por **Samuel**). Plataforma Web Responsive + App Móvil Instalable (PWA) bilingüe (`ES / EN`) para Gimnasios B2B / Cadenas Multi-Sede, Entrenadores Personales Independientes y Consola Super-Admin.

## Estructura del proyecto

| Carpeta / Archivo | Qué es y qué contiene |
|---|---|
| [`frontend/`](frontend/) | **Aplicación web y PWA** (React + Vite JS + React Router + Tailwind CSS v4 + `vite-plugin-pwa` + IndexedDB offline-first). Incluye las 5 interfaces: Landing Concierge, Cliente PWA, Entrenador (Modo Estudio + Modo Piso), Empresa Multi-Sede + Recepción PIN y Super-Admin. |
| [`backend/`](backend/) | **API REST y Tiempo Real** (Node.js + Express en capas + Socket.io + Web Push VAPID + Auth JWT/Refresh + Dos QR + Motor matemático OKLCH/`<feColorMatrix>` + Adaptador Claude IA con `MOCK_AI_MODE=true` + 9 migraciones SQL/RLS y 4 semillas para Supabase). |
| [`interfaces/`](interfaces/) | **5 prototipos HTML visuales aprobados** (`5/5 PASS` en QA): `cliente`, `entrenador-web`, `entrenador-movil-pwa`, `empresa-recepcion` y `super-admin`. Referencia visual Wabi-Sabi digital. |
| [`docs/`](docs/) | **Guías operativas**, empezando por [guia-despliegue-produccion.md](docs/guia-despliegue-produccion.md) para correr en local y desplegar a producción (Railway + Supabase). |
| [`cerebro/`](cerebro/) | **Bóveda documental Obsidian** con las reglas funcionales, biomecánicas, de marca y arquitectura (`01-..07-`, `brand-book/`, `raw/` solo lectura y `scripts/validar.py`). |
| [`AGENTS.md`](AGENTS.md) · [`CLAUDE.md`](CLAUDE.md) | **Reglas raíz** de marca única (**SEM**), gobernanza IA y mantenimiento de la bóveda. |

## Arranque rápido en local

```bash
# Terminal 1 — Backend (http://localhost:4000)
cd backend && npm run dev

# Terminal 2 — Frontend PWA (http://localhost:5173)
cd frontend && npm run dev
```

## Verificación de pruebas y bóveda

```bash
cd backend && npx jest --runInBand --testPathIgnorePatterns=rls.integration.test.js
cd frontend && npm test && npm run build
python3 cerebro/scripts/validar.py
```
