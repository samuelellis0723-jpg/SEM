---
title: "Botón Llamar al Entrenador con contexto automático"
area: cliente
type: pattern
tags: ["llamar-entrenador", "tiempo-real", "asistencia", "ubicacion", "cliente"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md", "raw/sem/samuel dijo .md"]
---

# Botón Llamar al Entrenador con contexto automático

## En resumen

- Durante toda la sesión activa, el cliente dispone de un botón destacado (**"Llamar al entrenador"**) acentuado en color Terracota / Sello (`#A52D23`).
- Al presionarlo, el cliente no tiene que escribir dónde está ni buscar al entrenador por todo el gimnasio: **SEM adjunta automáticamente su nombre, el ejercicio o máquina que tiene marcado como activo y su posición en la cola de atención**.
- Este flujo elimina la incertidumbre en sala y garantiza una atención ordenada por orden de llegada.

## Cómo funciona la llamada de asistencia

```
VISTA DEL CLIENTE (EN SALA)                 MOTOR DE TIEMPO REAL SEM              DASHBOARD DEL ENTRENADOR
┌──────────────────────────────┐           ┌──────────────────────────┐          ┌───────────────────────────────┐
│ • Ejercicio activo marcado:  │           │ Empaqueta payload:       │          │ • Alerta visual/sonora en vivo│
│   "Prensa 45° - Serie 2"     │           │ 1. ID y nombre cliente   │          │ • Muestra: Cliente + Máquina  │
│ • Cliente toca botón:        │──────────►│ 2. Ejercicio/máquina hoy │─────────►│ • Inserta en cola FIFO según  │
│   [ Llamar al entrenador ]   │           │ 3. Timestamp (orden FIFO)│          │   orden exacto de solicitud   │
└──────────────────────────────┘           └──────────────────────────┘          └───────────────────────────────┘
```

## Reglas de experiencia para el cliente

1. **Accesibilidad permanente:** El botón está siempre visible mientras una sesión de entrenamiento esté en curso.
2. **Cero fricción de escritura:** Como el cliente ya seleccionó qué ejercicio está ejecutando (incluso si alteró el orden original porque una máquina estaba ocupada), el sistema deduce su ubicación en el gimnasio a partir del ejercicio activo.
3. **Redirección automática a entrenadores disponibles en sala:** Si el entrenador titular del cliente no está en su turno en ese momento, **la alerta se redirige automáticamente a los entrenadores que estén disponibles en sala** (según su registro de presencia activa por QR), garantizando que el cliente nunca quede sin atención.
4. **Feedback en tiempo real (`"En cola"` → `"Voy en camino"` → `"Atendido"`):** Una vez presionado el botón, el cliente ve su lugar en la lista de espera; en cuanto el entrenador toca **`"Voy yo"`** en su panel, el cliente recibe en pantalla la confirmación inmediata (*"El entrenador [Nombre] va en camino hacia ti"*) hasta que la asistencia se marca como completada.

## Conectado con

- [Sesión activa, calentamiento y control de ejecución](sesion-activa-y-ejecucion.md)
- [Sistema de alarma y cola de atención en tiempo real](../05-Interfaz-Entrenador/cola-atencion-tiempo-real.md)
- [Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai](../07-Marca-Sistema-Visual-y-Arquitectura/estetica-wabi-sabi-paleta-tipografia.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.1 (Contexto automático en el botón "llamar al entrenador": Nombre + Ejercicio/máquina actual + Orden de llegada) y sección 3.1.4
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 15 (lista de espera personalizada en orden de marcaje cuando varias personas llaman al entrenador a la vez)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 18 y 26 (alarma y botón de llamar al entrenador)

[Mapa de la Interfaz del Cliente](README.md) · [Inicio](../README.md)
