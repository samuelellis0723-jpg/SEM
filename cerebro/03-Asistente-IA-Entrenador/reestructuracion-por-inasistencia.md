---
title: "Reestructuración de rutinas por inasistencia o imprevistos"
area: asistente-ia
type: pattern
tags: ["reestructuracion", "inasistencia", "ia", "entrenador", "adaptacion"]
status: active
source: "raw/sem/con respecto a las entrevistas se dijo.md"
sources: ["raw/sem/con respecto a las entrevistas se dijo.md", "raw/sem/entrevistas.md", "raw/sem/documento_maestro_del_proyecto_SEM.md"]
---

# Reestructuración de rutinas por inasistencia o imprevistos

## En resumen

- En la vida real los clientes faltan al gimnasio por imprevistos, pero **faltar unos días o una sola semana no altera sus objetivos ni degrada sus capacidades físicas** lo suficiente como para justificar cambiar toda su rutina.
- Por regla fisiológica y operativa de **SEM**, la **reestructuración completa de rutina con IA por inasistencia se dispara únicamente cuando el cliente acumula una ausencia prolongada de 3 semanas o más (`≥ 3 semanas` sin escanear su QR o sin entrenar)**, o cuando cambia su disponibilidad de días por semana (ej. pasar de 2 a 3 o 5 días).
- Para ausencias cortas (menores a 3 semanas), el cliente conserva su rutina actual (aplicando como máximo el **Modo Rampa de Retorno Pre-Autorizado** el primer día que regresa); mientras que tras `≥ 3 semanas` de ausencia, el sistema muestra automáticamente una alerta en código (`$0` tokens) al entrenador y, **solo cuando el entrenador pulsa `[Generar readaptación con IA]`**, la IA produce la propuesta con **Vista de Diferencias (Diff)** para su aprobación (evitando gastar tokens en clientes que abandonaron el gimnasio).

## Por qué la reestructuración completa ocurre a partir de las 3 semanas

En una ausencia corta de pocos días o 1 semana, las adaptaciones neuromusculares y la fuerza base del atleta se mantienen estables: cambiarle toda la rutina cada vez que falta unos días saturaría de alertas al entrenador y confundiría al cliente. En cambio, a partir de las **3 semanas de inactividad**, sí existe pérdida de acondicionamiento y riesgo real de lesión si intenta retomar con las cargas previas.

## Flujo de la Tool de Reestructuración (Detección QR ≥ 3 Semanas / Cambio de Días → IA + Entrenador)

```
1. DISPARADOR DE AUSENCIA              2. ANÁLISIS DEL AGENTE IA                3. BANDEJA DEL ENTRENADOR (DIFF)
┌─────────────────────────────┐       ┌─────────────────────────────────┐      ┌───────────────────────────────┐
│ • Ausencia corta (< 3 sem): │       │ Si es ≥ 3 semanas (o cambio de  │      │ • Ve en su Bandeja Central el │
│   Mantiene su plan actual   │       │ días disponibles por semana):   │      │   Diff Biomecánico (3 líneas  │
│   (+ Modo Rampa el Día 1).  │       │ • Evalúa tiempo inactivo y      │      │   con qué cambió y por qué)   │
│ • Ausencia larga (≥ 3 sem)  │──────►│   motivo (salud vs. horario)    │─────►│ • Opciones en 1 clic:         │
│   detectada por QR o cambio │       │ • Cruza con palancas y límites  │      │   [Aprobar] [Editar] o        │
│   de días (2, 3 o 5 días):  │       │ • Genera plan de readaptación   │      │   [Descartar y mantener plan] │
└─────────────────────────────┘       └─────────────────────────────────┘      └───────────────────────────────┘
```

## Criterios que aplica la IA según la duración de la ausencia

| Escenario de ausencia del cliente | Acción del sistema en SEM |
|---|---|
| **Ausencia corta (pocos días o 1–2 semanas)** | **No se reestructura la rutina completa**, ya que sus capacidades físicas y objetivos siguen vigentes. El cliente retoma su plan actual (activando el **Modo Rampa Pre-Autorizado** en su primera sesión de regreso para cuidar articulaciones). |
| **Ausencia prolongada (`≥ 3 semanas` sin escanear QR) por motivo personal / viaje / desmotivación** | Se dispara la **Tool de IA de Reestructuración**: propone al entrenador un bloque de readaptación progresiva adecuado a sus palancas para recuperar fuerza y movilidad sin lesionarse. |
| **Pausa por enfermedad, operación o lesión reportada** | Propone una reestructuración clínica de retorno progresivo con reducción de volumen/carga y reactivación de movilidad bajo revisión obligatoria del entrenador. |
| **Cambio permanente o mensual de días disponibles (ej. de 2 a 3 o 5 días)** | Reconstruye la partición semanal (*split*) completa del mesociclo manteniendo el objetivo y las restricciones biomecánicas del perfil. |

> **Regla de oro y "Modo Rampa de Retorno Pre-Autorizado":**
> - Ninguna reestructuración semanal completa calculada por la IA altera el plan del cliente sin confirmación del entrenador.
> - **Solución al "Limbo del Día de Retorno":** Si el cliente faltó varios días sin avisar y de pronto llega al gimnasio a primera hora, escanea su QR y quiere entrenar *antes* de que el entrenador haya revisado la propuesta de reestructuración, el sistema no lo bloquea ni lo deja con cargas riesgosas: activa automáticamente por ese día el **"Modo Rampa de Retorno Pre-Autorizado"** (una regla de seguridad pre-aprobada por el entrenador al inicio del ciclo, como reducir un `15 %` el peso sugerido o `-1 serie` en multiarticulares y reforzar la movilidad del calentamiento), mientras el entrenador firma el reajuste del resto de la semana.

## Conectado con

- [Hallazgos clave de las entrevistas con entrenadores](../01-Vision-y-Estrategia/hallazgos-entrevistas-entrenadores.md)
- [Generación de rutinas personalizadas con el Agente IA](generacion-rutinas-personalizadas.md)
- [Gobernanza de IA y autoridad final del entrenador](gobernanza-ia-aprobacion-humana.md)
- [Ficha integral del cliente y aprobación de rutinas](../05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md)

## Fuentes del proyecto

- [con respecto a las entrevistas se dijo](../raw/sem/con%20respecto%20a%20las%20entrevistas%20se%20dijo.md) · línea 1 (diseño completo de la tool de IA para analizar ausencias del cliente y reestructurar la rutina de la semana siguiente con confirmación del entrenador)
- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (cambios de disponibilidad por universidad/vacaciones, enfermedades o viajes que obligan a reprogramar cada 4–6 semanas)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.4 (gobernanza y aprobación del entrenador)

[Mapa del Asistente de IA](README.md) · [Inicio](../README.md)
