---
title: "Alertas de fin de ciclo y agenda de reevaluación"
area: entrenador
type: pattern
tags: ["alertas-ciclo", "reevaluacion", "citas", "mediciones", "entrenador"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/entrevistas.md", "raw/sem/documento_maestro_del_proyecto_SEM.md"]
---

# Alertas de fin de ciclo y agenda de reevaluación

## En resumen

- En un gimnasio tradicional, muchos clientes pasan meses repitiendo la misma rutina porque nadie recuerda cuándo vence su ciclo de programación.
- **SEM** monitorea automáticamente la duración del plan de cada cliente (mensual o mesociclo de 4 a 6 semanas) y **muestra una alerta visual y sutil dentro de la interfaz** (sin correos automatizados invasivos) cuando el plazo está por cumplirse, manteniendo la estética limpia del sistema.
- Esta alerta habilita un **calendario de citas integrado en SEM** para reservar la fecha y hora de las nuevas mediciones, toma de fotos de antes/después, reevaluación de tests físicos y generación del siguiente mesociclo con el entrenador asignado.

## Cómo opera el aviso automático y el calendario de citas

```
[Faltan pocos días para cumplir el ciclo de 4–6 semanas]
                         │
                         ▼
         [SEM muestra Alerta Visual Sutil en Interfaz]
            ├──► Al Entrenador: "El ciclo de [Cliente] está por cerrarse."
            └──► Al Cliente: "Tu ciclo está por completarse. Reserva tu cita de mediciones."
                         │
                         ▼
         [Calendario Integrado de Citas en SEM (Con Bloqueo Cruzado Ciego)]
            • El entrenador configura sus propios bloques y horarios según su agenda
            • Bloqueo cruzado ciego: si tiene cita o turno en un Gimnasio, esa hora aparece
              como "No disponible" para sus Clientes Personales (y viceversa), sin revelar
              jamás al gimnasio la existencia ni los datos de su cartera privada
            • Si el ciclo vence unos días antes de la fecha de la cita, SEM mantiene activa
              la rutina en "Modo Continuidad" para no dejar al cliente con pantalla vacía
                         │
                         ▼
         [Cita de Reevaluación Presencial o Virtual]
            • Nuevas medidas de composición corporal / InBody (manual o foto/PDF con IA)
            • Fotos comparativas del cierre de mes
            • Retest de movilidad o fuerza (según criterio del entrenador)
            • Actualización de días disponibles para el nuevo mes
                         │
                         ▼
         [Agente IA + Entrenador actualizan desbloqueos internos y aprueban el Nuevo Ciclo]
```

## Qué se revisa en la cita de cambio de ciclo

1. **Mediciones y fotos del cierre de mes:** Registro de evolución corporal y actualización de la galería comparativa antes/después en el perfil del cliente.
2. **Desbloqueo de ejercicios:** Evaluación de si las articulaciones o patrones que tenían ejercicios correctivos ya superaron la limitación para habilitar variantes más exigentes.
3. **Actualización de variables de vida:** Confirmación de cuántos días por semana podrá entrenar el cliente en el nuevo ciclo (por ejemplo, cambios por semestre universitario o trabajo).
4. **Revisión de acompañamiento nutricional:** Si tras dos o tres ciclos la constancia en sala es alta pero la composición corporal no avanza al ritmo esperado, se documenta la recomendación de asistir a un profesional en nutrición.

## Conectado con

- [Periodización por fases y desbloqueo de ejercicios](../02-Biomecanica-y-Evaluacion/periodizacion-y-desbloqueo.md)
- [Progreso, metas mensuales, eventos y buzón del cliente](../04-Interfaz-Cliente/progreso-metas-y-comunidad.md)
- [Ficha integral del cliente y aprobación de rutinas](ficha-integral-y-aprobacion.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 11 y 15 (si una persona va terminando con el plan, la app avisa que ya casi se cumple el plazo y se agenda una cita para nuevas mediciones, fotos de antes y después y avances)
- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (programaciones cada 4 a 6 semanas, reevaluación con fotos/InBody, ajuste de días disponibles y retest de fuerza al tercer mes)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.3 (reevaluación periódica mensual/trimestral para desbloqueo de ejercicios)

[Mapa de la Interfaz del Entrenador](README.md) · [Inicio](../README.md)
