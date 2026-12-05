---
title: "Buzón directo a la empresa y reporte de máquinas dañadas"
area: empresa
type: pattern
tags: ["reportes", "maquinas", "buzon-empresa", "canal-anonimo", "empresa"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/documento_maestro_del_proyecto_SEM.md"]
---

# Buzón directo a la empresa y reporte de máquinas dañadas

## En resumen

- **SEM** separa la comunicación técnica de entrenamiento (cliente ↔ entrenador) de la gestión de instalaciones y convivencia (cliente → empresa).
- Los comentarios generales sobre el gimnasio, los **reportes de máquinas en mal estado** y las **denuncias anónimas de acoso o mala conducta** viajan directamente desde la interfaz del cliente hacia el panel de la **Empresa**, sin pasar por el entrenador.
- Este diseño protege la privacidad del usuario cuando reporta situaciones delicadas y permite a la administración reparar equipos dañados con rapidez.

## Tipos de reporte en el canal directo a la Empresa

| Tipo de reporte | Quién lo envía y visibilidad | Acción en la Interfaz de la Empresa |
|---|---|---|
| **1. Máquina o equipo en mal estado (Con agrupación anti-spam y 3 estados)** | Enviado por el cliente o entrenador seleccionando la máquina afectada. Si ya fue reportada hoy en esa sede, el sistema ofrece **`[+1 Confirmar avería]`** en vez de duplicar tickets. | Agrupa los avisos en **1 sola tarjeta priorizada** con 3 estados: **`Reportada (En verificación)`** → **`Confirmada en Reparación`** (activa un aviso sutil en la sede para que los clientes usen hoy su *Ejercicio alternativo equivalente*) → **`Reparada / Operativa`** (limpia la alerta en toda la sucursal). |
| **2. Comentarios y sugerencias del servicio** | Enviado desde el perfil del cliente; **no pasa por la bandeja del entrenador**. | Se recibe en el módulo de **control de comentarios** de la administración para evaluar la satisfacción real en la sucursal. |
| **3. Canal de reporte anónimo (convivencia / acoso)** | Enviado con opción de anonimato total desde la vista del cliente. | Llega exclusivamente a la gerencia/administración del gimnasio para activar protocolos internos de seguridad y convivencia. |

## Por qué este canal no pasa por el entrenador

1. **Objetividad e independencia:** Si un cliente desea reportar una inconformidad sobre la atención recibida en sala o una situación incómoda en el gimnasio, necesita la certeza de que su mensaje llega directamente a la administración.
2. **Enfoque del entrenador:** Libera al entrenador de reclamos administrativos o de mantenimiento fuera de su alcance, permitiéndole concentrarse en la biomecánica y la cola de atención en vivo.

## Conectado con

- [Progreso, metas mensuales, eventos y buzón del cliente](../04-Interfaz-Cliente/progreso-metas-y-comunidad.md)
- [Métricas de ocupación, personal y fechas de registro](metricas-ocupacion-y-personal.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 11 y 18 (comentarios en la página que no llegan al entrenador sino directo a la página de la empresa, así como reporte de si alguna máquina está en mal estado, y control de comentarios en Empresa)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.6 (Canal de reporte anónimo de máquinas dañadas o situaciones de acoso/conducta directamente a la administración del gimnasio)

[Mapa de Administración y Operación](README.md) · [Inicio](../README.md)
