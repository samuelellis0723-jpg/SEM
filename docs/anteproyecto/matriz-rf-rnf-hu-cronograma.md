# Anteproyecto — SEM (Sistema de Entrenamiento Biomecánico Inteligente)

**Institución:** FWD Costa Rica — Proyecto Final Full Stack  
**Autor / Founder:** Samuel  
**Fecha:** Diciembre 2026  

---

## 1. Introducción
**SEM** es una plataforma web responsive y aplicación móvil instalable (PWA) diseñada para gimnasios B2B multi-sede y entrenadores personales independientes en Costa Rica. Resuelve la desconexión entre la evaluación biomecánica inicial, la prescripción personalizada de rutinas asistida por inteligencia artificial con aprobación humana obligatoria, el acompañamiento en tiempo real en piso y la operación administrativa de membresías y sedes.

## 2. Objetivos

### Objetivo General
Desarrollar e implementar una plataforma Full Stack Web y PWA multi-tenant (**SEM**) que integre evaluación biomecánica, prescripción asistida por agentes de inteligencia artificial con respaldo científico, operación en tiempo real y cumplimiento de la Ley N.° 8968 de Costa Rica.

### Objetivos Específicos
1. **Diseñar** una arquitectura segura multi-tenant en PostgreSQL con Row-Level Security (RLS), control de roles relacional, revocación persistente de sesiones y cumplimiento integral de la Ley N.° 8968.
2. **Construir** cinco interfaces adaptativas bilingües (`ES/EN`) en React + Vite + PWA para Cliente, Entrenador (Estudio y Piso), Empresa Multi-Sede, Recepción con PIN aislado y Consola Super-Admin.
3. **Implementar** un ecosistema de nueve agentes de inteligencia artificial con Anthropic Claude (incluyendo un Agente Investigador Científico y un Agente RAG Biomecánico con citas verificables) bajo aprobación humana obligatoria y protección estricta de datos personales.
4. **Integrar** APIs externas reales desde el backend (tipo de cambio oficial BCCR/Hacienda, Resend, Web Push VAPID y fuentes científicas abiertas) junto con tres flujos automatizados exportados en n8n.
5. **Validar** la calidad técnica del sistema mediante pruebas unitarias automatizadas en backend y frontend, documentación de base de datos (diagrama ER y diccionario) y despliegue productivo verificable.

---

## 3. Requerimientos Funcionales (RF)

| Código | Nombre | Descripción | Prioridad | Rol / Módulo |
|---|---|---|---|---|
| **RF-01** | Autenticación JWT y sesiones seguras | Inicio de sesión con bcrypt, cookies `HttpOnly`, refresh rotativo, recuperación de contraseña y revocación persistente al cerrar sesión. | Alta | Todos / Seguridad |
| **RF-02** | Multi-tenancy y espacios de trabajo | Soporte para gimnasios multi-sede y entrenadores independientes con cambio de workspace y branding OKLCH/WCAG. | Alta | Super-Admin / Empresa |
| **RF-03** | Activación PWA por QR de invitación | Invitaciones firmadas de un solo uso (TTL 48 h) con aceptación explícita de Términos y Política de Privacidad. | Alta | Cliente / Empresa |
| **RF-04** | Evaluación biomecánica integral | Registro de antropometría (palancas + 24 medidas), 14 categorías de tests físicos, InBody (24 campos) y fotos EXIF-free con URLs firmadas. | Alta | Entrenador / Biomecánica |
| **RF-05** | Notas privadas aisladas | Notas clínicas del entrenador titular estrictamente excluidas del cliente, empresa e IA. | Alta | Entrenador / Privacidad |
| **RF-06** | Prescripción asistida por IA con aprobación humana | Generación de mesociclos (`ai_proposal`), Copiloto bajo demanda respetando candados 🔒 y readaptación por ausencia ≥ 21 días. | Alta | Entrenador / IA |
| **RF-07** | Investigación científica y RAG con citas | Ingesta automatizada desde PubMed, Europe PMC, OpenAlex, Semantic Scholar y RSS BJSM en Markdown/JSON para consulta RAG informativa con citas. | Alta | Entrenador / IA / n8n |
| **RF-08** | Ejecución de entrenamiento PWA y modo offline | Sesión activa con calentamiento, visor anatómico, timer, registro de series e idempotencia offline vía IndexedDB. | Alta | Cliente / PWA |
| **RF-09** | Cola FIFO y piso en vivo (Socket.io) | Botón "Llamar al entrenador", toma/liberación/cierre de llamados en tiempo real y notificaciones Web Push. | Alta | Cliente / Entrenador |
| **RF-10** | Recepción con PIN y QR rotativo HMAC | Kiosco aislado por PIN de 4 dígitos, escaneo de QR rotativo (60 s), pases diarios y semáforo de pagos 100 % manual sin IA. | Alta | Recepción / Empresa |
| **RF-11** | Operación Empresa y reportes | Importación CSV de miembros, reportes de máquinas con votos `+1`, buzón anónimo, eventos y reasignación de cartera. | Media | Empresa |
| **RF-12** | Tipo de cambio BCCR y analítica IA | Visualización de tipo de cambio oficial `CRC ↔ USD` en pantalla y agente analista de retención sobre agregados anónimos. | Media | Empresa / Entrenador |
| **RF-13** | Gobernanza Ley N.° 8968 | Política de Privacidad, Términos, registro de aceptaciones en BD, portabilidad y baja/anonimización de cuenta con confirmación por contraseña y correo real. | Alta | Cliente / Seguridad |

---

## 4. Requerimientos No Funcionales (RNF)

| Código | Nombre | Descripción | Prioridad | Módulo |
|---|---|---|---|---|
| **RNF-01** | Seguridad y aislamiento RLS | `ENABLE`/`FORCE ROW LEVEL SECURITY` en las 43 tablas de negocio, consultas parametrizadas, `helmet` CSP, CORS restringido y rate limiting. | Alta | Backend / BD |
| **RNF-02** | Protección de PII en IA | Eliminación automática de datos personales antes de invocar Anthropic Claude, delimitadores anti prompt-injection y `ai_usage_logs`. | Alta | IA |
| **RNF-03** | Integraciones fail-closed | Webhooks y endpoints de n8n protegidos con `X-Service-Key` / HMAC que rechazan si el secreto no está configurado. | Alta | Integraciones |
| **RNF-04** | Accesibilidad y diseño Wabi-Sabi | Contraste mínimo WCAG `>= 4.50:1`, soporte bilingüe `ES/EN` y validación `jest-axe`. | Media | Frontend |
| **RNF-05** | Resiliencia y pruebas | Suite automatizada Jest en backend y frontend ejecutable con un comando único y circuit breaker/timeouts en APIs externas. | Alta | QA / DevOps |

---

## 5. Historias de Usuario (HU)

| Código | Historia de Usuario | Criterios de Aceptación | Prioridad | RF |
|---|---|---|---|---|
| **HU-01** | **Como** entrenador, **quiero** registrar la evaluación biomecánica y generar una propuesta de rutina con IA, **para** aprobarla antes de que la vea mi cliente. | La rutina nace en `ai_proposal`; el cliente en Día 0 no la ve hasta el clic de aprobación; los candados 🔒 se preservan. | Alta | RF-04, RF-06 |
| **HU-02** | **Como** entrenador, **quiero** consultar evidencia científica reciente mediante el Agente RAG con citas verificables, **para** fundamentar la selección de ejercicios sin perder mi autonomía clínica. | Devuelve respuesta con fuentes citadas (bóveda SEM / PubMed / BJSM) y bandera informativa sin bloquear prescripciones. | Alta | RF-07 |
| **HU-03** | **Como** cliente, **quiero** activar mi cuenta por enlace/QR aceptando Términos y Privacidad, **para** acceder a mi rutina en mi teléfono incluso con señal intermitente. | Token de un solo uso válido 48 h; aceptación guardada en `legal_acceptances`; sesión offline sincronizable. | Alta | RF-03, RF-08, RF-13 |
| **HU-04** | **Como** cliente, **quiero** llamar al entrenador desde mi rutina y mostrar mi QR rotativo en recepción, **para** recibir asistencia en piso y registrar mi asistencia sin fricción. | Cola FIFO en tiempo real vía Socket.io; QR HMAC rota cada 60 s; recepción muestra semáforo de pago manual. | Alta | RF-09, RF-10 |
| **HU-05** | **Como** administrador de gimnasio, **quiero** gestionar sedes, pagos manuales con tipo de cambio BCCR y obtener recomendaciones de retención IA sin exponer datos personales, **para** operar mi negocio con precisión. | Tipo de cambio visible en UI; pagos 100 % manuales ($0 IA); agente de retención usa solo agregados anónimos. | Alta | RF-10, RF-11, RF-12 |
| **HU-06** | **Como** usuario de SEM, **quiero** poder recuperar mi contraseña y solicitar la baja y anonimización de mi cuenta desde mi perfil, **para** ejercer mis derechos bajo la Ley N.° 8968. | Recuperación envía correo real; baja exige contraseña actual, anonimiza PII, registra en `data_deletion_requests` y envía confirmación. | Alta | RF-01, RF-13 |

---

## 6. Cronograma de Entregas (Diciembre 2026)

| Fecha | Día | Actividad | RF / HU | Entregable | Estado |
|---|---|---|---|---|---|
| 2026-12-03 | Jueves | Definición de visión, libro de marca (HEX/RGB/CMYK), 5 prototipos HTML y base de datos SQL + RLS (0001–0009). | RF-02, RF-04, RNF-01 | Bóveda `cerebro/`, `interfaces/`, migraciones 0001–0009 | Completado |
| 2026-12-05 | Sábado | Consolidación Full Stack: 5 portales React + Express + Socket.io + Offline IndexedDB + 6 agentes IA base. | RF-06, RF-08, RF-09, RF-10 | Backend + Frontend integrados y pruebas base | Completado |
| 2026-12-08 | Lunes | Flujos E2E entrenador–cliente, PWA y auditoría integral de avance técnico. | RF-04, RF-08, RF-11 | Rama `feat/estado-actual-proyecto` validada | Completado |
| 2026-12-09 | Martes | Migración `0010` (`roles`, revocación JWT, Ley 8968), reconexión E2E, Agentes IA 7–9 (Investigador + RAG + Retención), API BCCR, 3 workflows n8n, ER/Diccionario, pruebas en verde y salida a producción (`P-01..P-08`). | RF-01, RF-07, RF-12, RF-13, RNF-03 | Release `main` al 100 % + `n8n/*.json` + `docs/` | Completado / Listo para deploy |
