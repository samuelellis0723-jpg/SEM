# Diagrama Entidad–Relación (ER) — SEM (PostgreSQL + RLS)

Modelo relacional normalizado (3FN) con **44 tablas de negocio** organizadas en **7 dominios (A–G)** (`0001..0012`, incluyendo Prospección IA `0011` y Memoria Agéntica multi-formato `0012`) más `schema_migrations`, protegido en su totalidad con `ENABLE` y `FORCE ROW LEVEL SECURITY` para el rol `sem_app_role`.

```mermaid
erDiagram
  ROLES ||--o{ TENANT_MEMBERSHIPS : "define rol"
  TENANTS ||--o{ BRANCHES : "tiene sedes"
  TENANTS ||--o{ TENANT_MEMBERSHIPS : "agrupa"
  USERS ||--o{ TENANT_MEMBERSHIPS : "pertenece"
  USERS ||--o{ AUTH_REFRESH_TOKENS : "sesiones"
  USERS ||--o{ REVOKED_TOKENS : "jti revocados"
  USERS ||--o{ PASSWORD_RESET_TOKENS : "recuperacion"
  USERS ||--o{ LEGAL_ACCEPTANCES : "Ley 8968"
  USERS ||--o{ DATA_DELETION_REQUESTS : "baja cuenta"
  USERS ||--o{ PUSH_SUBSCRIPTIONS : "web push"
  USERS ||--o{ SUPER_ADMIN_PROSPECTS : "prospeccion IA (0011)"
  USERS ||--o{ SCIENTIFIC_EVIDENCE_DOCS : "curaduria review_status (0011)"
  TENANTS ||--o{ PWA_INVITE_TOKENS : "invitaciones"
  TENANTS ||--o{ CONCIERGE_REQUESTS : "onboarding"

  TENANTS ||--o{ CLIENT_PROFILES : "clientes"
  USERS ||--o{ CLIENT_PROFILES : "perfil"
  CLIENT_PROFILES ||--o{ MEMBERSHIPS_PAYMENTS : "pagos manuales"
  CLIENT_PROFILES ||--o{ ATTENDANCE_LOGS : "asistencia QR"

  CLIENT_PROFILES ||--o{ ANTHROPOMETRY_RECORDS : "palancas"
  CLIENT_PROFILES ||--o{ PHYSICAL_TESTS : "14 tests"
  CLIENT_PROFILES ||--o{ INBODY_RECORDS : "composicion"
  CLIENT_PROFILES ||--o{ PROGRESS_PHOTOS : "fotos EXIF-free"
  CLIENT_PROFILES ||--o{ TRAINER_PRIVATE_NOTES : "notas aisladas"

  EXERCISES_CATALOG ||--o{ ANIMATION_REQUESTS : "animaciones"
  CLIENT_PROFILES ||--o{ MESOCYCLES : "planificacion"
  MESOCYCLES ||--o{ MICROCYCLES_WEEKS : "semanas"
  MICROCYCLES_WEEKS ||--o{ ROUTINE_DAYS : "dias"
  ROUTINE_DAYS ||--o{ ROUTINE_EXERCISES : "prescripcion"
  EXERCISES_CATALOG ||--o{ ROUTINE_EXERCISES : "catalogo"
  ROUTINE_DAYS ||--o{ WORKOUT_SESSIONS : "sesiones"
  WORKOUT_SESSIONS ||--o{ WORKOUT_SET_LOGS : "series"
  WORKOUT_SESSIONS ||--o{ POST_SESSION_FEEDBACK : "feedback"

  TENANTS ||--o{ FLOOR_CALL_QUEUE : "cola FIFO"
  TENANTS ||--o{ CHAT_CONVERSATIONS : "chat"
  CHAT_CONVERSATIONS ||--o{ CHAT_PARTICIPANTS : "participantes"
  CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : "mensajes"
  TENANTS ||--o{ MACHINE_REPORTS : "maquinas"
  MACHINE_REPORTS ||--o{ MACHINE_REPORT_VOTES : "votos +1"
  TENANTS ||--o{ COMPANY_INBOX : "buzon anonimo"
  TENANTS ||--o{ GYM_EVENTS : "eventos"
  TENANTS ||--o{ APPOINTMENTS : "citas sin solape"
  TENANTS ||--o{ AI_USAGE_LOGS : "bitacora 10 agentes IA"
  TENANTS ||--o{ INTEGRATION_LOGS : "bitacora integraciones"
  SCIENTIFIC_EVIDENCE_DOCS ||--o{ AI_USAGE_LOGS : "memoria agentica RAG (0012)"
```
