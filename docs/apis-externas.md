# Integraciones con APIs Externas — SEM

Todas las llamadas a servicios y APIs externas se ejecutan **exclusivamente desde el backend (`backend/src/services/`)** con `AbortController` (timeouts estrictos), manejo de errores tipado y registro en `public.integration_logs`. Jamás se exponen llaves privadas en el frontend.

| API Externa | Servicio Backend | Endpoint / Uso | Timeout y Resiliencia | Visualización en Pantalla | Configuración requerida |
|---|---|---|---|---|---|
| **Tipo de Cambio BCCR / Hacienda CR (`CRC ↔ USD`)** | `backend/src/services/exchangeRateService.js` | `GET /api/v1/public/exchange-rate` | Timeout 5 s, caché 6 h, respaldo local si hay caída | Badge `BCCR 1 USD ≈ ₡...` en `SelectorMoneda.jsx` (Pagos Entrenador / Empresa) | Pública (sin llave) |
| **APIs Científicas Abiertas (NCBI PubMed, Europe PMC, OpenAlex, Semantic Scholar, RSS BJSM)** | `backend/src/services/agents/scientificResearchAgent.js` | `POST /api/v1/ai/research/ingest` y workflow n8n `01` | Timeout 8 s por fuente, tolerancia a fallos parciales | Citas verificables con enlace en `PanelRagCientifico.jsx` | Abiertas (sin llave obligatoria) |
| **Anthropic Claude API** | `backend/src/ai/aiProvider.js` y `backend/src/services/agents/` | Los 9 agentes de IA (`/api/v1/ai/*`) | Timeout 15 s (Haiku) / 35 s (Sonnet), circuit breaker 5 fallos / 30 s | Estudio de Rutina, Ficha, Bandeja IA, Empresa, Super-Admin | `ANTHROPIC_API_KEY` + `MOCK_AI_MODE=false` |
| **Resend (Correo Transaccional)** | `backend/src/services/emailService.js` | Invitaciones PWA, recuperación de contraseña, confirmación de baja Ley 8968 | Fallback a `mockOutbox` en dev/test | Flujos de activación, recuperación y baja de cuenta | `RESEND_API_KEY` + `MOCK_EMAIL_MODE=false` |
| **Web Push (VAPID)** | `backend/src/services/pushService.js` | `POST /api/v1/push/subscribe` + alertas cola FIFO | Validación anti-SSRF estricta (HTTPS público) y purga de `404/410` | Notificaciones móviles PWA | `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` |
