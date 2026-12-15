# Diccionario de Datos — SEM (44 Tablas de Negocio)

Motor: **PostgreSQL 15+ (Supabase)** · Migraciones reversibles `0001..0012` en `backend/src/db/migrations/`. Todas las tablas de negocio tienen `ENABLE` y `FORCE ROW LEVEL SECURITY` para `sem_app_role` y privilegios revocados para `anon`.

## Dominio A · Tenants, Sedes y Concierge (`0002`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `tenants` | `id (UUID)` | `owner_user_id -> users(id)` | Gimnasios B2B o entrenadores independientes; guarda tokens OKLCH, `wcag_contrast_ratio >= 4.50`, `grace_days` y `qr_hmac_secret_enc`. |
| `branches` | `id (UUID)` | `tenant_id -> tenants(id)`, `manager_user_id -> users(id)` | Sedes de cada tenant; almacena `kiosk_pin_hash` (bcrypt) y configuración de adaptador biométrico. |
| `concierge_requests` | `id (UUID)` | `assigned_admin_id -> users(id)` | Solicitudes públicas de onboarding enviadas desde Landing (`gym_b2b` / `independent_trainer`). |

## Dominio B · Identidad, Membresías y Sesiones (`0003`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `users` | `id (UUID)` | — | Identidad única global (`email_normalized` único activo), `password_hash` (bcrypt), `token_version`, `is_platform_super_admin`, `preferred_locale`. |
| `tenant_memberships` | `id (UUID)` | `tenant_id -> tenants`, `user_id -> users`, `role -> roles(code)`, `default_branch_id`, `active_branch_id` | Relación usuario–tenant–rol (`UNIQUE(tenant_id, user_id)`) y estado de turno en piso (`shift_status`). |
| `auth_refresh_tokens` | `id (UUID)` | `user_id -> users`, `active_tenant_id -> tenants`, `replaced_by_token_id` | Refresh tokens opacos con rotación por familia (`family_id`) y detección de reutilización. |
| `pwa_invite_tokens` | `id (UUID)` | `tenant_id`, `branch_id`, `target_user_id`, `created_by_user_id` | Invitaciones QR de acceso PWA (SHA-256, un solo uso, TTL 48 h). |
| `push_subscriptions` | `id (UUID)` | `user_id`, `tenant_id` | Suscripciones Web Push VAPID (endpoints validados anti-SSRF). |

## Dominio C · Clientes, Pagos Manuales y Asistencia (`0004`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `client_profiles` | `id (UUID)` | `tenant_id`, `user_id`, `home_branch_id`, `assigned_trainer_id` | Expediente del cliente (`onboarding_state`, `medical_flags_json`, `portability_consent`, `last_attendance_at`). |
| `memberships_payments` | `id (UUID)` | `tenant_id`, `branch_id`, `client_profile_id`, `recorded_by_user_id` | Control de pagos 100 % manual sin IA (`period_end >= period_start`, semáforo verde/ámbar/terracota/pase diario). |
| `attendance_logs` | `id (UUID)` | `tenant_id`, `branch_id`, `client_profile_id`, `user_id` | Entradas y presencia en sala (QR HMAC 60 s, cédula, adaptador huella) con expiración TTL. |

## Dominio D · Biomecánica y Privacidad Clínica (`0005`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `anthropometry_records` | `id (UUID)` | `tenant_id`, `client_profile_id`, `recorded_by_user_id` | Palancas corporales rápidas y 24 medidas opcionales en cm. |
| `physical_tests` | `id (UUID)` | `tenant_id`, `client_profile_id`, `evaluated_by_user_id` | 14 categorías de evaluación física incluyendo los 5 patrones submáximos. |
| `inbody_records` | `id (UUID)` | `tenant_id`, `client_profile_id`, `uploaded_by_user_id`, `ai_confirmed_by_user_id` | Composición corporal (24 métricas) manual o confirmada tras borrador IA. |
| `progress_photos` | `id (UUID)` | `tenant_id`, `client_profile_id`, `uploaded_by_user_id`, `mesocycle_id` | Rutas privadas EXIF-free; restricción `CHECK (ai_processing_forbidden = true)`. |
| `trainer_private_notes` | `id (UUID)` | `tenant_id`, `client_profile_id`, `trainer_user_id` | Notas privadas exclusivas del entrenador titular; restricción `CHECK (ai_excluded = true)`. Excepción aprobada por Samuel: el Copiloto IA del propio entrenador titular sí las lee como contexto; no las expone a clientes, empresa ni otros entrenadores. |

## Dominio E · Catálogo, Prescripción y Ejecución (`0006`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `exercises_catalog` | `id (UUID)` | `tenant_id`, `owner_trainer_id`, `default_alternative_exercise_id` | Catálogo bilingüe global (48 base) y privado por entrenador con 10 patrones de movimiento. |
| `animation_requests` | `id (UUID)` | `tenant_id`, `private_exercise_id`, `requested_by_user_id` | Solicitudes de animaciones anatómicas revisadas por Super-Admin. |
| `trainer_templates` | `id (UUID)` | `tenant_id`, `trainer_user_id` | Plantillas reutilizables de rutinas del entrenador. |
| `mesocycles` | `id (UUID)` | `tenant_id`, `client_profile_id`, `trainer_user_id` | Ciclos de entrenamiento (`draft`, `ai_proposal`, `approved_by_trainer`, `archived`). |
| `microcycles_weeks` | `id (UUID)` | `tenant_id`, `mesocycle_id` | Semanas dentro de un mesociclo. |
| `routine_days` | `id (UUID)` | `tenant_id`, `microcycle_week_id` | Días de entrenamiento y protocolo de calentamiento. |
| `routine_exercises` | `id (UUID)` | `tenant_id`, `routine_day_id`, `exercise_id`, `alternative_exercise_id` | Prescripción de series, reps, carga, RIR, candado `is_locked_by_trainer` y cápsulas "por qué" ES/EN. |
| `workout_sessions` | `id (UUID)` | `tenant_id`, `client_profile_id`, `routine_day_id` | Sesiones ejecutadas con idempotencia offline (`client_sync_id`). |
| `workout_set_logs` | `id (UUID)` | `tenant_id`, `workout_session_id`, `routine_exercise_id`, `executed_exercise_id` | Registro real de series, repeticiones, peso y RPE. |
| `post_session_feedback` | `id (UUID)` | `tenant_id`, `workout_session_id`, `client_profile_id`, `rating_target_trainer_id` | Sensación post-entreno y calificación anónima de entrenadores (`CHECK` impide asociar cliente si es anónima). |

## Dominio F · Tiempo Real, Operación y Bitácora IA (`0007`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `floor_call_queue` | `id (UUID)` | `tenant_id`, `branch_id`, `client_profile_id`, `claimed_by_trainer_id` | Cola FIFO de llamadas en vivo al entrenador en piso. |
| `chat_conversations` | `id (UUID)` | `tenant_id` | Salas de mensajería entrenador–cliente. |
| `chat_participants` | `(conversation_id, user_id)` | `conversation_id`, `user_id` | Control de pertenencia a conversaciones. |
| `chat_messages` | `id (UUID)` | `tenant_id`, `conversation_id`, `sender_user_id` | Mensajes de texto y notas de audio privadas. |
| `machine_reports` | `id (UUID)` | `tenant_id`, `branch_id`, `reported_by_user_id` | Reportes de máquinas dañadas con 3 estados (`reported`, `in_repair`, `operational`). |
| `machine_report_votes` | `(report_id, user_id)` | `report_id`, `user_id` | Votos `+1` anti-spam sobre reportes existentes. |
| `company_inbox` | `id (UUID)` | `tenant_id`, `branch_id`, `sender_user_id` | Buzón de sugerencias y denuncias anónimas (`CHECK (NOT is_anonymous OR sender_user_id IS NULL)`). |
| `gym_events` | `id (UUID)` | `tenant_id`, `branch_id`, `created_by_user_id` | Eventos, retos y avisos del gimnasio. |
| `appointments` | `id (UUID)` | `tenant_id`, `branch_id`, `trainer_user_id`, `client_profile_id` | Agenda con `EXCLUDE USING gist` sin solapamiento inter-tenant y RPC ciega `get_trainer_busy_slots`. |
| `ai_usage_logs` | `id (UUID)` | `tenant_id`, `user_id` | Bitácora de consumo, proveedor, modelo, tokens, costo estimado y latencia de los 10 agentes de IA (incluido `prospecting_agent`). |

## Dominio G · Roles, Seguridad, Ley N.° 8968, Integraciones, Memoria Agéntica y Prospección (`0010`–`0012`)
| Tabla | PK | Relaciones (FK) | Propósito y reglas clave |
|---|---|---|---|
| `roles` | `code (TEXT)` | Referenciada por `tenant_memberships(role)` | Catálogo relacional oficial de los 6 roles de SEM. |
| `revoked_tokens` | `jti (TEXT)` | `user_id -> users`, `tenant_id -> tenants` | Revocación persistente de access tokens JWT y sesiones de kiosco al cerrar sesión. |
| `password_reset_tokens` | `id (UUID)` | `user_id -> users` | Tokens de recuperación de contraseña de un solo uso (SHA-256, TTL 30 min). |
| `legal_acceptances` | `id (UUID)` | `user_id -> users`, `tenant_id -> tenants` | Registro auditable de aceptación de Política de Privacidad y Términos (Ley N.° 8968). |
| `data_deletion_requests` | `id (UUID)` | `user_id -> users`, `tenant_id -> tenants` | Bitácora de solicitudes de baja y anonimización con nota de retención contable legal. |
| `integration_logs` | `id (UUID)` | `tenant_id -> tenants` | Bitácora de integraciones externas (n8n, BCCR, Resend, APIs científicas). |
| `scientific_evidence_docs` | `id (UUID)` | `reviewed_by_user_id -> users` (`0011`) | Memoria Agéntica multi-formato (`0010`, `0011`, `0012`): artículos científicos (`pubmed`, `europe_pmc`, `semantic_scholar`, `openalex`, `bjsm_rss`, `sem_internal`) y fuentes cargadas estilo NotebookLM (`upload_pdf`, `upload_markdown`, `upload_pptx`, `web_url`, `manual_text`). Incluye curaduría (`review_status`: `pending`/`published`/`discarded`, `reviewed_at`), metadatos de archivo (`source_type`, `file_name`, `mime_type`, `file_size_bytes`, `raw_content_text`) y toggle granular `is_active_in_prescription` consumido por Copiloto IA, Generador de Mesociclos y Agente RAG. |
| `super_admin_prospects` | `id (UUID)` | `created_by_user_id -> users` (`0011`) | Pipeline comercial del Agente #10 (`prospecting_agent`): leads `gym_b2b` e `independent_coach`, `match_score` (0–100), etapa (`discovered`, `contacted`, `demo`, `converted`, `discarded`), razones IA (`ai_reasons_json`) y borrador comercial (`ai_draft_message`). Política RLS `super_admin_prospects_super_admin_all` exclusiva para `platform_super_admin`. |
