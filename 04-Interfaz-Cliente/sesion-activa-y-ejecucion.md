---
title: "Sesión activa, calentamiento y control de ejecución"
area: cliente
type: pattern
tags: ["sesion-activa", "calentamiento", "rutina-diaria", "control-ejercicios", "cliente"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/alex dijo.md", "raw/sem/samuel dijo .md"]
---

# Sesión activa, calentamiento y control de ejecución

## En resumen

- La vista diaria del cliente en **SEM** reemplaza las tablas frías de registro por un **flujo guiado de sesión activa** que inicia con el calentamiento específico para los grupos musculares del día.
- El usuario presiona **"Empezar rutina"**, selecciona qué ejercicio va a ejecutar en ese momento (pudiendo alterar el orden si una máquina está ocupada) y registra el inicio y término de cada bloque.
- El sistema incorpora una **alerta de advertencia cuando un ejercicio queda sin marcar**, ayudando tanto al cliente como al entrenador a llevar un control fiel del cumplimiento de la sesión.

## Paso a paso de una sesión de entrenamiento en SEM

1. **Visualización del día y entrenador asignado:** Al abrir la plataforma, el cliente ve claramente quién es el entrenador que lleva su proceso, qué grupo muscular o sesión le corresponde hoy y cuál es su meta del ciclo actual.
2. **Bloque de calentamiento específico:** Antes de los ejercicios principales, la interfaz presenta el calentamiento articular y muscular correcto según el día de entreno y las alertas biomecánicas de su perfil (ej. activación de manguito rotador o movilidad de cadera).
3. **Botón "Empezar rutina":** Inicia el estado de sesión activa en tiempo real, permitiendo que el entrenador vea en su dashboard que el cliente está entrenando en ese momento.
4. **Selección flexible del ejercicio activo y "Ejercicio alternativo equivalente":**
   - El cliente marca el ejercicio que va a comenzar en ese instante.
   - Si la máquina del ejercicio #1 está ocupada en el gimnasio, el cliente puede alterar primero el orden y pasar al ejercicio #2 o #3.
   - Si la máquina sigue ocupada o fue reportada como **dañada / fuera de servicio** en el gimnasio, la tarjeta del ejercicio le permite desplegar un **"Ejercicio alternativo equivalente"** pre-aprobado por la IA y el entrenador para sus palancas corporales, evitando que improvise movimientos riesgosos.
   - Marcar el ejercicio activo actualiza automáticamente la ubicación/máquina del cliente para el botón **"Llamar al entrenador"**.
5. **Guía visual, temporizador sutil de descanso y confirmación limpia del peso utilizado:**
   - Para el ejercicio en curso se despliegan la **animación anatómica en bucle**, las series, repeticiones, un **temporizador visual sutil con el tiempo de descanso recomendado entre series**, el **peso sugerido/aprobado por el entrenador** y la cápsula **"¿Por qué este ejercicio?"**.
   - El cliente puede **confirmar con un toque el peso sugerido o anotar de forma limpia con qué peso lo realizó**, manteniendo la estética minimalista (sin tablas saturadas tipo Hevy) pero registrando su curva real de fuerza hacia la evaluación de récord personal (**PR**).
6. **Control de inicio, fin y alerta por ejercicio sin marcar:**
   - El sistema registra cuándo se inicia y cuándo se termina cada ejercicio.
   - Si el cliente intenta cerrar la sesión o avanzar dejando un ejercicio programado sin completar/marcar, **SEM** muestra una **alerta de advertencia** para evitar olvidos involuntarios o reportar si hubo algún impedimento.
7. **Check-in rápido al finalizar la sesión (Separación entre Feedback Físico y Valoración Anónima Semanal):**
   - Al concluir la rutina del día (lo cual también cierra automáticamente el estado de presencia activa del cliente en el gimnasio), el cierre de sesión separa dos canales:
     - **A) Sensación física y molestia articular (Vinculado al perfil del cliente):** El cliente indica su esfuerzo percibido (ej. *Fluida*, *Exigente pero bien*, *Me ahogué en el cardio*) y si tuvo alguna molestia articular puntual (hombro, rodilla, lumbar). Este dato **sí se asocia a la ficha del cliente** para que su entrenador titular y la IA sepan exactamente a quién ajustarle el cardio o un ejercicio lesivo.
     - **B) Valoración de la atención / experiencia (100 % Anónima con entrega una vez a la semana):** Si el cliente emite una calificación negativa sobre la atención recibida, **el aviso para el entrenador se agrupa y entrega únicamente una vez a la semana** (usando motivos de opción múltiple sin texto libre identificable), de forma que el sistema jamás revela qué cliente realizó esa valoración ni siquiera en carteras pequeñas o días de baja asistencia.
8. **Optimización UX y persistencia local (*Offline-First* en sala):**
   - Todo el estado de la sesión activa (ejercicio actual, series completadas, pesos confirmados y temporizador sutil) se guarda instantáneamente en el almacenamiento local del dispositivo (`localStorage` / `IndexedDB`) y se sincroniza en segundo plano, logrando una respuesta de `0 ms` al tacto y evitando perder el progreso si la señal móvil falla dentro del gimnasio.

## Conectado con

- [Transparencia pedagógica: el porqué biomecánico de cada ejercicio](../03-Asistente-IA-Entrenador/transparencia-pedagogica-por-que.md)
- [Botón Llamar al Entrenador con contexto automático](boton-llamar-entrenador.md)
- [Panel de clientes asignados y actividad en vivo](../05-Interfaz-Entrenador/panel-clientes-en-vivo.md)
- [Visor de animaciones anatómicas por grupo muscular](../07-Marca-Sistema-Visual-y-Arquitectura/visor-animaciones-anatomicas.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 11 (botón empezar rutina, calentamiento correcto según el día, visibilidad del entrenador asignado, control de cuándo empieza y termina un ejercicio y alerta de advertencia cuando no se marcó un ejercicio)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.1 (alterar orden si una máquina está ocupada) y sección 3.1.4 (Interfaz para Clientes)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 21–27 y 49 (experiencia guiada y visual superior a Hevy)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 24–30 (rutina diaria/semanal y guía visual)

[Mapa de la Interfaz del Cliente](README.md) · [Inicio](../README.md)
