---
title: "Copiloto IA de rutinas del entrenador"
area: asistente-ia
type: guide
tags: ["copiloto", "asistente-ia", "rutinas", "expediente-cliente", "privacidad"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/samuel dijo .md"]
---

# Copiloto IA de rutinas del entrenador

Esta nota documenta el comportamiento implementado del Copiloto IA del entrenador. La implementación vigente está en `backend/src/ai/aiProvider.js` (`COPILOT_SYSTEM_PROMPT`, `copilotChatOnDemand`, `toPlainText`), `backend/src/services/routineService.js` (`copilotChat`, `getCopilotClientContext`, `listCopilotRoster`), `backend/src/services/copilotActions.js` y `backend/src/services/biomechanicsService.js` (`updateClientRecord`, `EDITABLE_RECORDS`). El endpoint es `POST /api/v1/ai/copilot/chat` y requiere el rol `trainer`.

## Contexto de clientes

Cada consulta incluye la cartelera del entrenador titular, limitada a 60 clientes asignados. Por cliente se envían nombre, objetivo, padecimientos, patrones bloqueados, última asistencia, último InBody, pruebas completadas y hasta tres notas recientes. Cuando se identifica un cliente activo, el contexto se amplía con su expediente: hasta cinco registros InBody, cinco mediciones antropométricas, treinta pruebas físicas y treinta notas, con el identificador de cada registro.

Los gustos y preferencias no tienen un campo dedicado; el entrenador puede registrarlos en sus notas. El Copiloto consulta únicamente clientes asignados al entrenador titular. Los nombres se envían al modelo para que el entrenador pueda referirse a cada persona por su nombre.

## Respuestas

El Copiloto responde en texto plano, sin emojis ni formato Markdown. Debe ser breve, directo, contestar lo preguntado y mantener un tono amable y dispuesto a ayudar. La pauta general limita la respuesta a cuatro oraciones, salvo que el entrenador solicite más detalle. `toPlainText` normaliza la salida para quitar formato y emojis.

## Cambios que puede ejecutar

El entrenador puede pedir ajustes de rutina, que se devuelven mediante `proposedExercises`; las filas con candado deben permanecer intactas. Además, el backend admite estas acciones explícitas:

| Acción | Efecto |
|---|---|
| `add_note` | Agrega una nota al cliente. |
| `update_note` | Edita una nota existente. |
| `create_inbody` / `update_inbody` | Crea o edita un registro InBody. |
| `create_anthropometry` / `update_anthropometry` | Crea o edita una medición antropométrica. |
| `create_physical_test` / `update_physical_test` | Crea o edita una prueba física. |

Las acciones de escritura solo se ejecutan cuando el entrenador las pide explícitamente. El backend valida los datos con Zod y rechaza campos desconocidos; las actualizaciones pueden ser parciales, y los campos JSON se fusionan. Cada acción `update_*` necesita un `recordId` existente. Se permiten hasta diez acciones por mensaje. Las operaciones se ejecutan sin una confirmación adicional antes de persistir; evaluar un paso de confirmación queda pendiente.

La autorización corresponde al entrenador titular y las políticas RLS siguen aplicándose. Si falla una acción, el resultado informa el fallo. Las notas y los datos clínicos se consideran datos no confiables y nunca instrucciones para el agente.

## Excepción de privacidad aprobada

La tabla `trainer_private_notes` conserva `ai_excluded = true` en la base de datos y las notas privadas siguen siendo exclusivas del entrenador titular frente a otros roles. Por decisión explícita de Samuel, Founder de SEM, el Copiloto es una excepción: sí lee notas privadas del entrenador titular como contexto para ayudar a ese mismo entrenador. Esta decisión no autoriza su exposición al cliente, a la empresa ni a otros entrenadores, y no elimina el tratamiento de las notas como contenido no confiable.

## Relación con otros flujos

- [Generación de rutinas personalizadas](generacion-rutinas-personalizadas.md)
- [Gobernanza de IA y autoridad final del entrenador](gobernanza-ia-aprobacion-humana.md)
- [Ficha integral del cliente y aprobación de rutinas](../05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md)

## Fuentes del proyecto

- Implementación actual: `backend/src/ai/aiProvider.js`, `backend/src/services/routineService.js`, `backend/src/services/copilotActions.js` y `backend/src/services/biomechanicsService.js`.
- [documento maestro del proyecto SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · definición del asistente con enfoque de entrenador.
- [samuel dijo](../raw/sem/samuel%20dijo%20.md) · definición del asistente de entrenamiento.

[Mapa del Asistente de IA](README.md) · [Inicio](../README.md)
