---
title: "Panel de clientes asignados y actividad en vivo"
area: entrenador
type: concept
tags: ["entrenador", "dashboard", "clientes-hoy", "tiempo-real"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md", "raw/sem/alex dijo.md"]
---

# Panel de clientes asignados y actividad en vivo

## En resumen

- La interfaz web del entrenador parte de la **base completa de Entrenador Individual** (incluyendo **`+ Agregar usuario`** con formulario completo inicial y **`Pagos y Membresías`**); cuando el entrenador selecciona un entorno de **Gimnasio Empresa**, los accesos exclusivos de entrenador individual se ocultan automáticamente y se activan la barra de equipo en sala y el control de presencia por QR.
- Al iniciar sesión en **SEM**, el entrenador puede alternar entre sus entornos aislados (**`[Mi lista de clientes personales]`**, **`[Nombre del Gimnasio 1]`** o **`[Nombre del Gimnasio 2]`** → **`[Continuar]`**), entrando a un panel 100 % aislado para ese espacio.
- En la parte superior del entorno de gimnasio, el entrenador dispone de una **barra de entrenadores con chat interno estilo WhatsApp**: muestra las fotos de perfil de los entrenadores de la sede con un **indicador en verde si están actualmente en el gimnasio** o **en gris si no están**, permitiendo tocar cualquier perfil para enviarse mensajes rápidos en sala.
- En la PWA móvil, la lista abre por defecto en **`En Sala Ahora`** y destaca en el tope un **Radar de Supervisión Preventiva** (*Día 1 / Rutina Nueva*, *Modo Rampa activo* o *Ejercicio con bandera articular*), organizando las notificaciones en **3 niveles jerárquicos** para no saturar la estética *Ma-ai*.

## 1. Barra Superior de Entrenadores Activos y Chat Interno (Estilo WhatsApp)

Para coordinar el piso del gimnasio sin depender de teléfonos personales ni gritar de un extremo a otro de la sala:

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ Sede: (👥 Equipo Sede) (🟢 Foto Ana) (🟢 Foto Marco) (⚪ Foto Luis)   [📷 QR] │
│         └─► Chat grupal   └─► Chat 1-a-1: Texto + Nota de voz + Pasar cliente │
└───────────────────────────────────────────────────────────────────────────────┘
```

- **Indicador de presencia en tiempo real:** Cada entrenador de la sucursal aparece en la parte superior con su foto de perfil y un botón/punto de estado al lado: **en verde** si está actualmente dentro del gimnasio en turno (según su QR de ingreso), o **en gris** si no está en las instalaciones.
- **Chat 1-a-1 y Chat del Equipo de la Sede:** El primer círculo abre el **Chat del Equipo de la Sede** (para avisos rápidos a todos los entrenadores de esa sucursal), y tocar la foto de cualquier entrenador abre su **chat privado 1-a-1 estilo WhatsApp**.
- **Texto, notas de voz y traspaso de cliente/llamado en 1 toque:** Dentro del chat, además de escribir mensajes o grabar **notas de voz rápidas** (ideal con manos ocupadas en piso), un entrenador puede **adjuntar y delegar en 1 toque la tarjeta de un cliente o un llamado activo de la cola** a un compañero en línea (ej. *"Ayúdame con este cliente en Prensa mientras termino de medir"*), manteniendo ocultas las fotos privadas de antes/después.

## 2. Estados de presencia y Radar de Supervisión Preventiva

Para que un entrenador con 80+ clientes no tenga que hacer scroll infinito en su celular, la vista móvil muestra expandidos por defecto **únicamente a los clientes presentes hoy** y resalta a quienes necesitan ojo clínico aunque no hayan tocado el botón de ayuda:

| Estado / Prioridad en el panel | Cómo se activa en SEM | Qué información muestra al entrenador |
|---|---|---|
| **🔥 Prioridad Preventiva en Sala** | Cliente presente en sala que está en su **Día 1 / Rutina Nueva**, en **Modo Rampa de retorno** o ejecutando un **ejercicio donde tiene bandera articular activa**. | Aparece fijo al tope de `En Sala Ahora` con una etiqueta de supervisión preventiva para que el entrenador se acerque proactivamente. |
| **En sala / Sesión activa** | El cliente ingresó con su QR al gimnasio e inició su rutina del día. | Nombre, grupo muscular del día, **ejercicio/máquina que está realizando ahora mismo** y progreso de series. Al tocarlo en móvil abre la **Tarjeta Táctica de 1 Pulgar**. |
| **En instalaciones (sin sesión iniciada)** | El cliente escaneó su QR de entrada en recepción pero aún no ha presionado "Empezar rutina". | Hora de ingreso al gimnasio y rutina programada para hoy. |
| **Programado hoy / Día libre (Colapsados)** | Aún no registra entrada por QR o tiene día de descanso. | Permanece colapsado en la vista móvil de piso y accesible mediante el buscador y filtros por chips del directorio `Clientes`. |

## 3. Jerarquía de Alertas en 3 Niveles (Protección del *Ma-ai*)

1. **Nivel 1 — Tiempo Real en Sala (Interrupción Activa en Terracota `#A52D23`):** *Únicamente* las llamadas del botón **"Llamar al entrenador"** mientras el entrenador está `"En turno"`.
2. **Nivel 2 — Bandeja Silenciosa de Trabajo (Tinta `#252520`, sin pop-ups en piso):** Reportes de dolor o fatiga post-sesión (vinculados al cliente), reestructuraciones por ausencias largas (`≥ 3 semanas`), planes de Día 0 y alertas de fin de ciclo (4–6 semanas); se agrupan sin ruido dentro de la pestaña **`Por Aprobar / Bandeja IA`**.
3. **Nivel 3 — Corte Semanal Anónimo:** El resumen privado y 100 % anónimo de valoraciones negativas se entrega **una sola vez por semana** fuera de hora pico con motivos de opción múltiple.

## Ventaja operativa en sala y escáner QR desde el teléfono del entrenador

1. **Escáner QR de respaldo en el móvil del entrenador:** Aunque el flujo principal en gimnasios utiliza un lector o tablet en la entrada para escanear el QR único del cliente, **la interfaz del entrenador en su teléfono incluye una función de cámara para escanear directamente el QR del cliente** en caso de que el gimnasio o el entrenador no cuenten con un lector dedicado en recepción.
2. **Control de turno activo y cierre automático de presencia (TTL):** El entrenador cuenta con un selector simple de *"En turno / Finalizar turno en sala"* (además del cierre automático por horario), mientras que la presencia de cada cliente en sala se cierra automáticamente al enviar su check-in de fin de sesión o tras `2.5 a 3 horas` desde el escaneo del QR.
3. **Resumen semanal privado y 100 % anónimo de valoraciones negativas:** Cuando algún cliente califica negativamente la atención recibida al finalizar su sesión, **no se envía una alerta inmediata el mismo día** (para evitar que un entrenador con pocos clientes deduzca por descarte quién fue). En su lugar, **las notificaciones de valoraciones negativas se agrupan y entregan una sola vez a la semana** de forma completamente privada, anónima y con motivos tipificados de opción múltiple, sin revelar jamás qué cliente realizó la calificación. Si estas valoraciones negativas se repiten con frecuencia en el tiempo, el sistema genera una alerta automática.

## Conectado con

- [Sesión activa, calentamiento y control de ejecución](../04-Interfaz-Cliente/sesion-activa-y-ejecucion.md)
- [Sistema de alarma y cola de atención en tiempo real](cola-atencion-tiempo-real.md)
- [Ficha integral del cliente y aprobación de rutinas](ficha-integral-y-aprobacion.md)
- [Control de acceso y presencia en vivo mediante QR](../06-Interfaz-Empresa-y-Operacion/control-acceso-qr.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.6 (clientes actualmente en el gym vía QR vs. quienes no han ingresado) y sección 3.1.3 (Vista general de clientes asignados y "Quién entrena hoy")
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 13–15 (login como entrenador y página de todos los usuarios de los que lleva el control)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 14–20 y 47 (listado de clientes y vista de "entrenamiento de hoy")

[Mapa de la Interfaz del Entrenador](README.md) · [Inicio](../README.md)
