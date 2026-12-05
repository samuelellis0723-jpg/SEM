---
title: "Periodización por fases y desbloqueo de ejercicios"
area: biomecanica
type: pattern
tags: ["periodizacion", "desbloqueo", "progresion", "mesociclo", "cardio"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/entrevistas.md", "raw/sem/Hellen dijo.md"]
---

# Periodización por fases y desbloqueo de ejercicios

## En resumen

- **SEM** organiza la evolución del cliente en fases estructuradas: **adaptación anatómica y movilidad (Mes 1)**, **reprogramación por mesociclos cada 4–6 semanas**, **ajustes cardiovasculares cada 15 días** y **reevaluación de fuerza (PR) al Mes 3**.
- El **sistema de desbloqueo de ejercicios** impide que un usuario con rigidez o baja estabilidad ejecute movimientos avanzados hasta completar los ejercicios correctivos/preparatorios y aprobar su reevaluación.
- También adapta el volumen, las series y los descansos al deporte u objetivo específico del cliente (hipertrofia, oxidación de grasa, boxeo, atletismo).

## Línea de tiempo del proceso de entrenamiento en SEM

```
[Día 1: Diagnóstico] ──► [Semanas 1–4/6: Fase 1 Adaptación y Correctivos]
                                │
                                ├─► Cada 15 días: Ajuste Cardiovascular (LISS ──► LISS + HIIT)
                                │
                         [Semana 4–6: Alerta de Fin de Ciclo]
                                │
                                ▼
                         [Cita de Nuevas Mediciones, Fotos Antes/Después y Ajuste de Días]
                                │
                                ▼
                         [Mes 2–3: Fase 2 Progresión y Retest de Fuerza (PR al Mes 3)]
                                │
                                ▼
                         [Desbloqueo de Ejercicios de Mayor Exigencia Biomecánica]
```

## 1. Sistema de desbloqueo biomecánico de ejercicios (Gestión interna del entrenador)

Cuando el diagnóstico inicial detecta una limitación (por ejemplo, rodillas rígidas, debilidad lumbar o falta de movilidad en el manguito rotador):

1. **Restricción gestionada internamente en el panel del entrenador:** Los ejercicios compuestos de alto riesgo para esa articulación quedan restringidos en el motor de IA y en la ficha técnica del entrenador. **El cliente solo ve sus ejercicios actuales aprobados**, sin listas de movimientos bloqueados que recarguen su interfaz o lo tienten a probar ejercicios para los que aún no está preparado.
2. **Asignación preparatoria:** El asistente de IA y el entrenador asignan calentamientos articulares específicos y ejercicios correctivos o de estabilidad base.
3. **Habilitación en el panel del entrenador tras la reevaluación:** Al cumplir el ciclo y superar la reevaluación periódica, el sistema y el entrenador **desbloquean internamente** las variantes más exigentes para integrarlas en el nuevo plan aprobado del cliente.

## 2. Cadencias de ajuste validadas con entrenadores

| Componente | Frecuencia de revisión | Cómo opera en SEM |
|---|---|---|
| **Acondicionamiento cardiovascular** | **Cada 15 días** | Inicia de menos a más (ej. 15 min de cardio **LISS** sostenido post-entreno). Se alimenta del **check-in de sensación al final de cada sesión** (*"¿Cómo sentiste la sesión hoy?"*): cuando el cliente reporta que ya no se ahoga y tolera el esfuerzo, la IA sugiere al entrenador incrementar tiempo/inclinación o combinar **LISS + HIIT**. |
| **Mesociclo de entrenamiento y mediciones** | **Cada 4 a 6 semanas** | La plataforma muestra una **alerta visual y sutil** en la interfaz cuando el plan está por vencer para agendar nuevas mediciones, subir fotos de avance y ajustar la rutina. El sistema no bloquea automáticamente los aumentos de carga, dejando la progresión de peso a criterio del entrenador. |
| **Test de fuerza (PR) a criterio del entrenador** | **Flexible desde el Mes 1 según perfil** | La evaluación de récord personal (**PR**) queda **100 % a criterio del entrenador según el perfil del usuario**: a una persona sedentaria que inicia desde cero no se le realiza ese test, mientras que a un atleta o usuario con amplia experiencia se le puede aplicar incluso **desde el primer mes**. |

## Conectado con

- [Hallazgos clave de las entrevistas con entrenadores](../01-Vision-y-Estrategia/hallazgos-entrevistas-entrenadores.md)
- [Batería de tests físicos iniciales](bateria-tests-fisicos.md)
- [Generación de rutinas personalizadas con el Agente IA](../03-Asistente-IA-Entrenador/generacion-rutinas-personalizadas.md)
- [Alertas de fin de ciclo y agenda de reevaluación](../05-Interfaz-Entrenador/alertas-ciclo-y-renovacion.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.3 (sistema de progresión y desbloqueo de ejercicios) y sección 3.1.2 (seguimiento continuo y desbloqueos)
- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (fases de Laura: cardio LISS/HIIT cada 15 días, programación cada 4–6 semanas y test PR al tercer mes) y línea 12 (fases de Juan Diego: mes 1 de adaptación y adecuación a boxeo/atletismo/hipertrofia)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 15 (alerta automática cuando el cliente va terminando el plan para agendar cita de nuevas mediciones y avances)

[Mapa de Biomecánica y Evaluación](README.md) · [Inicio](../README.md)
