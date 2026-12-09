---
title: "SEM · Mapa maestro del proyecto y del sitio"
area: vision
type: moc
tags: ["sem", "mapa", "documentacion", "producto"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/entrevistas.md", "raw/sem/con respecto a las entrevistas se dijo.md", "raw/sem/samuel dijo .md", "raw/sem/Hellen dijo.md", "raw/sem/alex dijo.md"]
---

# SEM · Mapa maestro del proyecto y del sitio

Abre la carpeta que contiene este archivo como bóveda en **Obsidian**. En GitHub o con cualquier agente de IA, este mismo índice es la puerta de entrada al cerebro documental de **SEM** (fundado por **Samuel**). Cada nota explica una característica, regla de negocio, flujo de interfaz o módulo del sitio web, la conecta con otras áreas y señala el documento o entrevista original en `raw/sem/` que la respalda.

[Catálogo de las 30 notas con descripción](Index.md) · [Índice por fuente original](indice-de-fuentes.md) · [Instrucciones para agentes](AGENTS.md)

## Áreas del cerebro de SEM

- [01 · Visión y Estrategia](01-Vision-y-Estrategia/README.md) — Comprende el problema biomecánico que resuelve **SEM**, su diferenciación frente a trackers genéricos, el modelo híbrido (Gimnasios B2B + Entrenadores Independientes) y los hallazgos de las entrevistas con entrenadores.
- [02 · Biomecánica y Evaluación](02-Biomecanica-y-Evaluacion/README.md) — Define cómo se capturan e interpretan las palancas antropométricas, los tests físicos iniciales en 5 patrones, la composición corporal (*InBody*/fotos en ayunas), el límite ético nutricional y la periodización con desbloqueo de ejercicios.
- [03 · Asistente de IA Entrenador](03-Asistente-IA-Entrenador/README.md) — Detalla el motor de IA biomecánico que prescribe rutinas personalizadas, explica el porqué de cada ejercicio, reestructura la rutina de la mano del entrenador ante inasistencias y respeta la aprobación humana.
- [04 · Interfaz del Cliente](04-Interfaz-Cliente/README.md) — Recorre desde el registro inicial y la bienvenida cálida hasta la sesión activa con calentamiento del día, el botón **"Llamar al entrenador"** con ubicación exacta, el avance de fotos antes/después y el buzón directo a la empresa.
- [05 · Interfaz del Entrenador](05-Interfaz-Entrenador/README.md) — Describe el panel de clientes presentes hoy en sala, la alarma y cola FIFO de atención en vivo con cierre *"Hecho"*, la ficha biomecánica integral con notas privadas, el aprobador de planes de IA y las alertas de fin de ciclo.
- [06 · Interfaz de Empresa y Operación](06-Interfaz-Empresa-y-Operacion/README.md) — Cubre el control de acceso y pagos mediante QR único, el buzón directo de máquinas dañadas y reportes anónimos, las métricas administrativas del gimnasio y la extensión modular para entrenadores independientes.
- [07 · Marca, Sistema Visual y Arquitectura](07-Marca-Sistema-Visual-y-Arquitectura/README.md) — Consolida el Libro de Marca de **SEM**, la estética *Wabi-Sabi digital* (*Claroscuro*, papel *washi*, tinta `#252520`, terracota `#A52D23`, tipografía y *Ma-ai*), la tinta digital y animaciones *"Corte de Espada"*, el visor anatómico en bucle y el mapa de los 7 módulos del sitio.

## Recorridos clave del sitio

- **Del ingreso del cliente a su primera rutina aprobada** · [Registro inicial, bienvenida cálida y acceso directo](04-Interfaz-Cliente/onboarding-y-bienvenida.md) → [Antropometría y palancas corporales en la selección de ejercicios](02-Biomecanica-y-Evaluacion/antropometria-y-palancas.md) → [Batería de tests físicos iniciales](02-Biomecanica-y-Evaluacion/bateria-tests-fisicos.md) → [Generación de rutinas personalizadas con el Agente IA](03-Asistente-IA-Entrenador/generacion-rutinas-personalizadas.md) → [Ficha integral del cliente y aprobación de rutinas](05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md)
- **Una sesión de entrenamiento en vivo dentro del gimnasio** · [Control de acceso y presencia en vivo mediante QR](06-Interfaz-Empresa-y-Operacion/control-acceso-qr.md) → [Panel de clientes asignados y actividad en vivo](05-Interfaz-Entrenador/panel-clientes-en-vivo.md) → [Sesión activa, calentamiento y control de ejecución](04-Interfaz-Cliente/sesion-activa-y-ejecucion.md) → [Visor de animaciones anatómicas por grupo muscular](07-Marca-Sistema-Visual-y-Arquitectura/visor-animaciones-anatomicas.md) → [Botón Llamar al Entrenador con contexto automático](04-Interfaz-Cliente/boton-llamar-entrenador.md) → [Sistema de alarma y cola de atención en tiempo real](05-Interfaz-Entrenador/cola-atencion-tiempo-real.md)
- **Qué ocurre cuando el cliente falta una semana o termina su ciclo** · [Reestructuración de rutinas por inasistencia o imprevistos](03-Asistente-IA-Entrenador/reestructuracion-por-inasistencia.md) → [Gobernanza de IA y autoridad final del entrenador](03-Asistente-IA-Entrenador/gobernanza-ia-aprobacion-humana.md) → [Alertas de fin de ciclo y agenda de reevaluación](05-Interfaz-Entrenador/alertas-ciclo-y-renovacion.md) → [Periodización por fases y desbloqueo de ejercicios](02-Biomecanica-y-Evaluacion/periodizacion-y-desbloqueo.md)
- **Cómo se ve, habla y estructura el sitio web SEM** · [Libro de marca, identidad y voz de SEM](07-Marca-Sistema-Visual-y-Arquitectura/libro-de-marca-y-voz.md) → [Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai](07-Marca-Sistema-Visual-y-Arquitectura/estetica-wabi-sabi-paleta-tipografia.md) → [Tinta digital, arte lineal y animaciones Corte de Espada](07-Marca-Sistema-Visual-y-Arquitectura/tinta-digital-y-microinteracciones.md) → [Mapa de módulos técnicos y funcionales del sitio](07-Marca-Sistema-Visual-y-Arquitectura/mapa-modulos-del-sitio.md)

## Encontrar evidencia

El [índice de las 6 fuentes originales](indice-de-fuentes.md) permite partir de los documentos fundacionales y entrevistas en `raw/sem/`. Para una consulta por área funcional, abre el mapa correspondiente o busca por etiquetas en Obsidian (`[area:asistente-ia]`, `[area:cliente]`, `[area:entrenador]`, `[area:diseno-arquitectura]`). Las reglas de consulta y mantenimiento están en [AGENTS.md](AGENTS.md).
# SEM
