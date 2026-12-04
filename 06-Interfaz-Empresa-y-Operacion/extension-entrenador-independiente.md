---
title: "Extensión modular para entrenadores independientes y control de pagos"
area: empresa
type: pattern
tags: ["entrenador-independiente", "membresias", "pagos", "evaluacion-virtual"]
status: active
source: "raw/sem/con respecto a las entrevistas se dijo.md"
sources: ["raw/sem/con respecto a las entrevistas se dijo.md", "raw/sem/entrevistas.md", "raw/sem/Hellen dijo.md"]
---

# Extensión modular para entrenadores independientes y control de pagos

## En resumen

- **Arquitectura base unificada:** La interfaz base del entrenador en **SEM** se construye directamente como la experiencia completa del **entrenador personal individual** —incluyendo el alta directa de usuarios (**`+ Agregar usuario`** con formulario completo inicial) y el **control de membresías y pagos**—. Cuando ese mismo entrenador opera dentro de un **Gimnasio Empresa**, la interfaz simplemente **oculta los accesos exclusivos del entrenador individual** (alta libre de clientes y cobro de pagos, ya que los gestiona recepción/empresa), manteniendo exactamente el mismo motor de prescripción y seguimiento.
- El alta de un nuevo usuario desde el panel individual incorpora un **interruptor superior (`Alta rápida` / `Alta completa con tiempo`)** para adaptarse al momento del entrenador: permite escribir el **objetivo principal en texto libre**, seleccionar mediante **tarjetas multi-selección los 11 tests físicos** a realizar con ese usuario y, en modo completo, capturar la ficha detallada de **mediciones antropométricas y longitudinales de pies a cabeza (`cm`)**, **bioimpedancia completa (`lb`, `%`, `TMB`)**, **padecimientos** y registro inicial de pago/membresía.
- Además, habilita el flujo de **evaluación y seguimiento remoto** para clientes que entrenan en otros gimnasios o ciudades.

## Funciones de la extensión para Entrenador Independiente

| Función | Problema que resuelve (validado en entrevistas) | Cómo opera en SEM |
|---|---|---|
| **1. Control administrativo manual de pagos (sin IA)** | Los entrenadores personales suelen llevar en cuadernos o chats quién pagó el mes (por SINPE Móvil, transferencia o efectivo), quién debe y desde qué fecha. | Tabla de estado administrativo por cliente (*Al día*, *Próximo a vencer* o *Pago pendiente con fecha y monto*). El entrenador registra manualmente si pagó o no (con moneda configurable `CRC ₡ / USD $` y adjunto opcional del comprobante solo como respaldo documental, **sin intervención de IA**), actualizando el vencimiento del ciclo de 4–6 semanas. |
| **2. Onboarding y evaluación virtual** | Un entrenador tiene clientes en otras zonas (ej. Guanacaste) a quienes no puede medir presencialmente en su gimnasio. | El cliente llena el formulario diagnóstico en **SEM**, sube sus **fotografías en ayunas** y adjunta el *InBody* o evaluación de su nutricionista/gimnasio local. |
| **3. Reestructuración tras ausencias largas (`≥ 3 semanas`) o cambios de días** | Los clientes remotos o personales se ausentan por periodos largos (`≥ 3 semanas`) o cambian sus días disponibles de entreno y pierden la continuidad del plan. | El entrenador recibe en su Bandeja Central la propuesta de la IA con **Vista Diff Biomecánica** para reajustar o descartar en segundos. |
| **4. Pantalla inicial de selección de entorno al ingresar (Gimnasios + Clientes Personales)** | Un entrenador puede trabajar en uno o dos gimnasios y además tener su lista de clientes personales por fuera, necesitando orden y privacidad absoluta. | Apenas el entrenador ingresa a **SEM**, le aparece una pantalla con sus opciones de trabajo: **`[Nombre del Gimnasio 1]`**, **`[Nombre del Gimnasio 2]`** (si trabaja en otro gimnasio) y **`[Mi lista de clientes personales]`**. Solo hace clic en la opción deseada y toca **`[Continuar]`**, con silencio automático de notificaciones cruzadas y la garantía de que ningún gimnasio verá jamás a sus clientes personales. |
| **5. Perfil con sello de "Entrenador Verificado" e integración directa de sus clientes** | En **SEM** ningún usuario entrena solo: todo cliente debe ser integrado por un gimnasio o por su entrenador personal dentro de su plan. | El entrenador sube sus **títulos, certificaciones y experiencia** para respaldar su perfil verificado en **SEM** y es él quien **integra y da de alta directamente a sus clientes** dentro de su plan activo. |
| **6. Planes escalables por cantidad de clientes** | Un entrenador que recién empieza no tiene el mismo volumen que uno consolidado. | La suscripción del entrenador en **SEM** se adapta por tramos de clientes activos (ej. *hasta 10 clientes*, *hasta 30 clientes*, *ilimitado*). |

## Integración limpia con el núcleo de SEM

Esta extensión no duplica la aplicación: reutiliza exactamente el mismo **motor biomecánico**, el mismo **asistente de IA**, la misma **ficha integral del cliente** y la misma **estética Wabi-Sabi digital**, activando únicamente la pestaña de control de membresías y evaluación remota cuando el perfil del profesional opera en modalidad independiente.

## Conectado con

- [Modelo híbrido: Gimnasios B2B y Entrenadores Independientes](../01-Vision-y-Estrategia/modelo-hibrido-b2b-independiente.md)
- [Hallazgos clave de las entrevistas con entrenadores](../01-Vision-y-Estrategia/hallazgos-entrevistas-entrenadores.md)
- [Reestructuración de rutinas por inasistencia o imprevistos](../03-Asistente-IA-Entrenador/reestructuracion-por-inasistencia.md)
- [Alertas de fin de ciclo y agenda de reevaluación](../05-Interfaz-Entrenador/alertas-ciclo-y-renovacion.md)

## Fuentes del proyecto

- [con respecto a las entrevistas se dijo](../raw/sem/con%20respecto%20a%20las%20entrevistas%20se%20dijo.md) · línea 1 (control de clientes e ingresos para entrenadores personales: registro de membresías, quiénes han pagado, quiénes no han pagado, si deben y desde cuándo)
- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (entrevista a Laura: uso de *Fit Manaje* para membresías/contabilidad y atención de clientes a distancia mediante formulario, fotos en ayunas e *InBody*)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 2 (adaptación tanto para empresas como para entrenadores independientes)

[Mapa de Administración y Operación](README.md) · [Inicio](../README.md)
