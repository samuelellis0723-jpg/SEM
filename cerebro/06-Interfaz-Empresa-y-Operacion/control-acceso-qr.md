---
title: "Control de acceso y presencia en vivo mediante QR"
area: empresa
type: pattern
tags: ["qr", "acceso", "asistencia", "membresias", "empresa", "entrenador"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md"]
---

# Control de acceso y presencia en vivo mediante QR y Huella Digital

## En resumen

- En **SEM**, el ingreso diario de **clientes** y **entrenadores** a las instalaciones se realiza mediante el **`QR de Entrada / Asistencia`** (mostrado desde el teléfono) o **escáner de huella digital** en los gimnasios que cuentan con lector biométrico en recepción (más búsqueda por cédula como contingencia). Este pase diario es distinto al **`QR de Acceso a la PWA`**, que se usa una sola vez al dar de alta al usuario para descargar la app e iniciar sesión con su token de invitación.
- La recepción opera bajo un **`Modo Recepción / Kiosco` bloqueado con PIN de 4 dígitos**, aislado del panel gerencial para que nadie en el mostrador pueda acceder al buzón de denuncias anónimas ni a las finanzas de la empresa.
- Al escanear el QR o poner la huella, la pantalla de recepción muestra durante 4 segundos la **foto oficial del rostro del cliente**, su entrenador de hoy y un **semáforo discreto de 3 estados** (*Verde: Al día*, *Ámbar: Días de gracia 1–3 días sin bloquear rutina*, *Terracota: Vencido con botón de pago rápido o pase por hoy*).

## Flujo del QR Único y Huella Digital en las tres interfaces

```
[Llegada al Gimnasio: Escaneo de QR Único o Huella Digital en Modo Recepción (PIN)]
                                │
   ├──► Modo A (Recepción): Lector de Huella Digital o Tablet/Lector QR en entrada
   └──► Modo B (Móvil Entrenador): Escaneado por el entrenador desde su teléfono
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
[1. Modo Recepción / Empresa] [2. Interfaz Entrenador]  [3. Interfaz Cliente]
• Muestra Foto oficial +      • Actualiza lista de      • En Verde o Ámbar (gracia
  Semáforo (Verde / Ámbar /     "En Sala Ahora" en esa    1-3 días): habilita rutina
  Terracota) y botón de         sede específica.          y pre-carga animaciones.
  pago SINPE o pase por hoy.  • Si el entrenador cubre  • En Terracota: solicita
• Cierra presencia sola al      turno en otra sede, lo    pasar por recepción.
  terminar rutina o 2.5-3 h.    conecta a esa cola hoy.
```

## Funcionalidades que habilita el acceso por QR o Huella Digital

1. **Modo Recepción / Kiosco aislado por PIN + QR rotativo anti-captura + Foto oficial:** Protege el panel administrativo del gimnasio con un PIN de 4 dígitos, firma el `QR de Entrada / Asistencia` con un token rotativo HMAC cada 60 segundos (con respaldo por cédula) y muestra la fotografía oficial del miembro al escanear, evitando el préstamo de capturas de pantalla por WhatsApp.
2. **Detección automática de sede (para Clientes y Entrenadores rotativos):** En cadenas como *Smart Fit* o *Gold's Gym*, al registrar su QR o huella en la Sede B, **SEM ubica automáticamente al cliente o al entrenador suplente en la Sede B durante ese turno**, enrutando llamadas y reportes de máquinas exclusivamente a esa sucursal.
3. **Días de gracia configurables (1 a 3 días) y acción rápida manual en puerta:** Evita frenar la fila en hora pico permitiendo entrenar durante la ventana de gracia con un recordatorio suave, y ofrece en recepción botones de 1 clic para **`[Registrar pago manual]`** (100 % manual sin IA) o **`[Autorizar pase por hoy]`**.
4. **Control de flujo, horarios pico y cierre automático de presencia (Check-Out / TTL):** Como en los gimnasios el QR se escanea al entrar pero rara vez al salir, **SEM cierra automáticamente el estado de presencia del cliente** en cuanto envía su *Check-in de fin de sesión* o tras cumplirse una ventana máxima (*TTL* de `2.5 a 3 horas` desde el escaneo de entrada). Para los entrenadores, el estado de presencia en sala se cierra con un botón de *"Finalizar turno en sala"* o automáticamente al concluir su horario de turno, manteniendo el aforo en vivo exacto y evitando redirigir llamadas a entrenadores que ya se retiraron.
5. **Pre-carga de animaciones del día al escanear el QR (Optimización UX):** El evento de escaneo del QR en la recepción (donde suele haber mejor señal o Wi-Fi) dispara en segundo plano la **pre-carga en caché de las animaciones anatómicas de la rutina de hoy**, garantizando reproducción instantánea dentro de la sala de pesas.
6. **Validación de pagos y estado de cuenta:** Al escanear el QR, el sistema comprueba automáticamente si la fecha de membresía está vigente o si el usuario aún no ha realizado su pago correspondiente.

## Conectado con

- [Modelo híbrido: Gimnasios B2B y Entrenadores Independientes](../01-Vision-y-Estrategia/modelo-hibrido-b2b-independiente.md)
- [Panel de clientes asignados y actividad en vivo](../05-Interfaz-Entrenador/panel-clientes-en-vivo.md)
- [Métricas de ocupación, personal y fechas de registro](metricas-ocupacion-y-personal.md)
- [Extensión modular para entrenadores independientes y control de pagos](extension-entrenador-independiente.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.6 (Acceso por QR único para clientes y entrenadores: guarda el flujo en la interfaz empresarial, muestra al entrenador quién está actualmente en el gym y quién no ha ingresado, y valida si un cliente no ha pagado aún)

[Mapa de Administración y Operación](README.md) · [Inicio](../README.md)
