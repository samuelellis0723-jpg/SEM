# Workflows de n8n — SEM (Espejo Visual de Procesos Reales)

Esta carpeta contiene los **3 workflows exportados en formato `.json`** listos para abrirse en n8n y visualizar los procesos y agentes del sistema.

> **Consolidación nativa en SEM:** Toda la ejecución real corre de forma nativa dentro del propio backend de SEM (`backend/src/jobs/cronJobs.js`, `backend/src/services/agents/` y `backend/src/services/emailService.js`), sin necesidad de hospedar un servidor n8n separado. Los endpoints opcionales `/api/v1/integrations/n8n/*` permanecen protegidos con autenticación de servicio fail-closed (`X-Service-Key`).

| Archivo | Disparador | Pasos que visualiza | Ejecución real en SEM |
|---|---|---|---|
| [`01-agente-investigador-cientifico.json`](01-agente-investigador-cientifico.json) | Cron semanal / Botón en Super-Admin | Consulta PubMed, Europe PMC, OpenAlex, Semantic Scholar y RSS BJSM → sintetiza en **Markdown/JSON** → indexa en PostgreSQL (`scientific_evidence_docs`) → alimenta al **Agente RAG Biomecánico** con citas bajo aprobación humana del entrenador. | `scientificResearchAgent.js` + `runScientificEvidenceSyncJob` + botón en `SuperAdminBandejaPagina.jsx`. |
| [`02-concierge-lead-intake.json`](02-concierge-lead-intake.json) | Solicitud en Landing (`POST /api/v1/public/concierge-requests`) | Valida el lead → notifica al Founder/Super-Admin por correo transaccional (Resend) y opcionalmente dispara webhook HMAC fail-closed. | `publicController.js` → `emailService.sendEmail` (+ webhook HMAC opcional). |
| [`03-alertas-retencion-y-gracia.json`](03-alertas-retencion-y-gracia.json) | Cron diario (07:00 CR) | Detecta ausencias ≥ 21 días, mesociclos próximos a vencer y miembros en período de gracia → notifica a entrenadores y envía recordatorios amables de pago manual. | `cronJobs.js` (`runAbsenceDay21AlertJob`, `runCycleEndingAlertJob`, `runGraceMembershipReminderJob`). |
