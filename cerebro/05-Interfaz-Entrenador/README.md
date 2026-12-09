---
title: "Mapa del Dashboard e Interfaz del Entrenador"
area: entrenador
type: moc
tags: ["entrenador", "dashboard", "cola-atencion", "aprobacion", "mapa"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md", "raw/sem/alex dijo.md"]
---

# Mapa del Dashboard e Interfaz del Entrenador

Presenta el centro de mando del entrenador en **SEM**, diseñado con una **arquitectura dual consciente del contexto**: **PWA Móvil a una mano ("Modo Piso")** para cuando camina por la sala de pesas, y **Vista Desktop / Laptop / Tablet ("Modo Estudio a 3 columnas")** para cuando se sienta a planificar, comparar avances y co-crear con la IA.

## Pantalla Inicial de Selección de Entorno (Al Iniciar Sesión)

Apenas el entrenador ingresa a **SEM** (igual que ocurre en la interfaz del cliente cuando pertenece a más de un espacio), lo primero que ve es una pantalla limpia de selección de entorno donde elige con un clic dónde va a trabajar y presiona **`[ Continuar ]`**:
1. **`[ Nombre del Gimnasio 1 (ej. Smart Fit / Gold's Gym) ]`**
2. **`[ Nombre del Gimnasio 2 ]`** *(si el entrenador también trabaja en otro gimnasio)*
3. **`[ Mi lista de clientes personales ]`** *(si atiende clientes privados por su cuenta)*

Al entrar a uno de estos espacios, **SEM** aísla por completo los clientes y silencia las notificaciones de los demás entornos mientras está en turno, garantizando que ningún gimnasio tenga acceso ni visibilidad sobre sus clientes personales.

## Estructura de Navegación (4 Vistas Principales + Barra Superior de Chat entre Entrenadores)

- **Barra Superior en Modo Gimnasio:** Incluye el switch de turno (`En turno / En Evaluación / Finalizar turno`), botón de **Cámara Escáner QR** y la **tira de avatares de los entrenadores de la sede** (con un círculo de **Chat del Equipo de la Sede** más la foto de cada entrenador con puntito **verde** si está actualmente en el gimnasio o **gris** si no está), permitiendo abrir un **chat estilo WhatsApp** con texto, notas de voz rápidas y envío en 1 toque de la tarjeta de un cliente o llamado de la cola para que un compañero lo cubra.
- **Las 4 Vistas de Navegación:**
  1. **`En Sala` (Móvil prioritario):** Cola de llamadas en vivo + Clientes presentes hoy con Radar de Supervisión Preventiva.
  2. **`Por Aprobar / Bandeja IA`:** Bandeja central de planes nuevos, dolores reportados post-sesión y reestructuraciones (para ausencias `≥ 3 semanas`) con **Vista Diff Biomecánica**.
  3. **`Clientes`:** Directorio buscable y filtrable que en móvil abre la **Tarjeta Táctica de 1 Pulgar** y en computadora/tablet despliega la **Ficha Integral y Estudio de IA a 3 columnas**.
  4. **`Agenda y Cartera`:** Calendario con bloqueo cruzado ciego entre entornos, wizard de evaluación en vivo y (en el entorno personal) control **100 % manual de pagos** (SINPE Móvil, transferencia o efectivo, sin IA).

## Operación en sala y tiempo real

- [Panel de clientes asignados, chat entre entrenadores y actividad en vivo](panel-clientes-en-vivo.md)
- [Sistema de alarma y cola de atención en tiempo real](cola-atencion-tiempo-real.md)

## Gestión clínica, planificación y seguimiento

- [Ficha integral del cliente, bandeja Diff y aprobación de rutinas](ficha-integral-y-aprobacion.md)
- [Alertas de fin de ciclo y agenda de reevaluación](alertas-ciclo-y-renovacion.md)

[Inicio](../README.md) · [Índice de fuentes](../indice-de-fuentes.md)

[Catálogo completo](../Index.md)
