---
title: "Progreso, metas mensuales, eventos y buzón del cliente"
area: cliente
type: concept
tags: ["progreso", "metas", "fotos-avance", "eventos-gym", "reportes", "cliente"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/con respecto a las entrevistas se dijo.md"]
---

# Progreso, metas mensuales, eventos y buzón del cliente

## En resumen

- Más allá de la rutina diaria, la interfaz del cliente en **SEM** centraliza su **meta del mes o ciclo**, sus **mediciones y fotografías de antes y después**, el **explorador por grupo muscular** y la **cartelera de eventos/promociones del gimnasio**.
- Todos los datos antropométricos, evaluaciones y fotos cargados por el entrenador se reflejan de forma clara y motivadora en el perfil personal del cliente.
- Incluye un **canal de comunicación y reporte directo hacia la empresa** (que no pasa por el entrenador) para informar sobre máquinas en mal estado, comentarios del servicio o situaciones de convivencia.

## Bloques funcionales del perfil del cliente

| Bloque en la vista del cliente | Qué permite hacer al usuario | Origen o destino de los datos |
|---|---|---|
| **1. Meta del ciclo y evolución** | Consultar el objetivo personalizado fijado para el mes o mesociclo (4–6 semanas) y la constancia semanal, mostrando únicamente sus ejercicios actuales aprobados (ya que los bloqueos/desbloqueos biomecánicos se gestionan internamente en el panel del entrenador). | Configurado y actualizado por el entrenador junto con el asistente de IA. |
| **2. Historial de medidas, fotos y calendario de citas** | Visualizar comparativas temporales de composición corporal (*InBody*), tests físicos y fotografías de progreso; subir sus propias fotos desde casa y **reservar en el calendario integrado la fecha y hora de su próxima cita de mediciones** al cerrarse el ciclo. | Carga bidireccional y agenda sincronizada con su entrenador titular. |
| **3. Filtro limpio por grupo muscular** | Consultar o filtrar ejercicios por categoría muscular (pectoral, espalda, pierna, hombro, core) mediante etiquetas tipográficas limpias que muestran sus animaciones en bucle, sin recargar la pantalla con mapas interactivos pesados. | Conectado al visor de animaciones anatómicas de **SEM** respetando el *Ma-ai*. |
| **4. Eventos y promociones del gym** | Enterarse de actividades especiales, retos, talleres, horarios o promociones vigentes dentro de su centro de entrenamiento. | Publicado desde la interfaz empresarial del gimnasio. |
| **5. Detección y reporte de inasistencia** | Además de la detección automática cuando lleva `X` días sin escanear su QR, el cliente puede informar anticipadamente si no podrá asistir por un imprevisto para reestructurar su plan. | Conectado al control de QR, al entrenador y a la tool de reestructuración de IA. |
| **6. Buzón directo a la Empresa y reporte de máquinas** | Enviar comentarios sobre las instalaciones, reportar una máquina en mal estado o emitir un reporte anónimo de conducta/acoso. | **Va directo a la interfaz de la Empresa**, sin pasar por el filtro del entrenador. |

## Conectado con

- [Composición corporal, historial médico y límite ético nutricional](../02-Biomecanica-y-Evaluacion/composicion-corporal-y-salud.md)
- [Reestructuración de rutinas por inasistencia o imprevistos](../03-Asistente-IA-Entrenador/reestructuracion-por-inasistencia.md)
- [Ficha integral del cliente y aprobación de rutinas](../05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md)
- [Buzón directo a la empresa y reporte de máquinas dañadas](../06-Interfaz-Empresa-y-Operacion/buzon-reportes-y-maquinas.md)
- [Visor de animaciones anatómicas por grupo muscular](../07-Marca-Sistema-Visual-y-Arquitectura/visor-animaciones-anatomicas.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 11 (meta del mes o ciclo, medidas y fotos del antes y después reflejadas desde la página del entrenador, comentarios y reporte de máquinas en mal estado que llegan directo a la página de la empresa sin pasar por el entrenador)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.5 (centralización de mediciones), sección 2.B.6 (canal de reporte anónimo) y sección 3.1.4 (eventos/promociones del gym y exploración por grupo muscular)
- [con respecto a las entrevistas se dijo](../raw/sem/con%20respecto%20a%20las%20entrevistas%20se%20dijo.md) · línea 1 (cliente informa al entrenador que no pudo asistir para reestructurar el plan)

[Mapa de la Interfaz del Cliente](README.md) · [Inicio](../README.md)
