# Workflows de n8n — SEM

Esta carpeta contiene los **3 workflows productivos exportados en formato `.json`** listos para importarse en n8n. Todos utilizan **credenciales de servicio permanentes (`X-Service-Key`)** o **firma HMAC fail-closed (`X-SEM-Signature`)**, nunca tokens JWT de usuario que expiran.

| Archivo | Disparador | Pasos principales | Problema que resuelve |
|---|---|---|---|
| [`01-agente-investigador-cientifico.json`](01-agente-investigador-cientifico.json) | Cron semanal | Consulta Europe PMC, OpenAlex y RSS de *British Journal of Sports Medicine* → estandariza a **Markdown y JSON** (en lugar de PDFs sin procesar) → guarda en Google Drive → sincroniza con `POST /api/v1/integrations/n8n/research-sync` (`X-Service-Key`). | Mantiene el conocimiento del **Agente RAG Biomecánico** respaldado con evidencia científica reciente de forma automática. |
| [`02-concierge-lead-intake.json`](02-concierge-lead-intake.json) | Webhook firmado disparado por `POST /api/v1/public/concierge-requests` | Valida firma HMAC-SHA256 en modo **fail-closed** (`N8N_WEBHOOK_SECRET`) → formatea el lead → notifica al Founder/Super-Admin. | Elimina el seguimiento manual lento de nuevos gimnasios y entrenadores interesados. |
| [`03-alertas-retencion-y-gracia.json`](03-alertas-retencion-y-gracia.json) | Cron diario (07:00 CR) | Consulta `GET /api/v1/integrations/n8n/daily-ops` con `X-Service-Key` → clasifica clientes ausentes ≥ 21 días, mesociclos por vencer y miembros en gracia → dispara alertas y recordatorios amables de pago manual. | Automatiza la retención preventiva y reduce bloqueos inesperados de acceso QR. |

## Variables requeridas en n8n y backend
- `SEM_BACKEND_URL`: URL pública del backend SEM.
- `N8N_SERVICE_API_KEY`: clave secreta compartida para `X-Service-Key` (el backend rechaza con `503` si falta).
- `N8N_WEBHOOK_SECRET`: secreto HMAC-SHA256 para validar webhooks salientes de SEM.
- `GOOGLE_DRIVE_EVIDENCE_FOLDER_ID`: ID de carpeta en Google Drive para los archivos `.md` / `.json`.
