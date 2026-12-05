---
title: "Modelo híbrido: Gimnasios B2B y Entrenadores Independientes"
area: vision
type: pattern
tags: ["b2b", "gimnasios", "entrenador-independiente", "modelo-negocio"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/entrevistas.md", "raw/sem/con respecto a las entrevistas se dijo.md"]
---

# Modelo híbrido: Gimnasios B2B y Entrenadores Independientes

## En resumen

- **SEM** comercializa **únicamente dos planes en su sitio web**: el **Plan para Cadenas y Gimnasios (B2B)** —pensado para cadenas multi-sede como *Smart Fit* o *Gold's Gym* y gimnasios locales— y el **Plan para Entrenadores Personales Independientes**.
- **Regla estricta de acceso de clientes:** En **SEM no existe la opción de que una persona entre sola al sitio a entrenar por su cuenta**. Todo cliente o usuario final debe estar **obligatoriamente integrado dentro del plan de un gimnasio o dentro del plan de un entrenador personal**, siendo el gimnasio (o el entrenador) quien integra y da de alta a los usuarios en la plataforma.
- Cuando un entrenador trabaja en un gimnasio y además atiende clientes privados por fuera, puede usar cuentas distintas si lo desea, pero **SEM le recomienda usar una misma cuenta unificada** garantizándole explícitamente que **el gimnasio jamás verá ni tendrá acceso a sus clientes personales**.

## Comparativa de los dos planes de SEM

| Dimensión | 1. Plan Cadenas y Gimnasios (B2B) | 2. Plan Entrenadores Personales |
|---|---|---|
| **A quién se le vende** | Cadenas multi-sucursal (ej. *Smart Fit*, *Gold's Gym*) y gimnasios independientes, escalando por número de sedes y volumen de miembros. | Entrenadores personales independientes (presenciales o virtuales), escalando por cantidad de clientes activos (*hasta 10, hasta 30, ilimitado*). |
| **Quién integra al cliente final** | **El gimnasio integra a sus clientes** (mediante importación masiva por Excel/CSV o enlace/alta directa de la sucursal). Ningún usuario entra sin estar vinculado al gimnasio. | **El entrenador personal integra a sus propios clientes** dentro de su plan activo. Ningún usuario entrena solo sin entrenador. |
| **Manejo de sedes y presencia** | **Soporte Multi-Sucursal:** Al escanear su **QR único** en una sede, **SEM** detecta en qué sucursal está hoy el cliente para enrutar llamadas y reportes de máquinas solo al personal de esa sede. | Seguimiento por sesión activa y calendario de citas del entrenador (con opción de escanear QR desde el teléfono del entrenador en sesiones presenciales). |
| **Evaluación inicial** | Presencial en la sucursal: tests físicos en sala, antropometría de palancas (con campos opcionales) e *InBody* (manual o foto/PDF con IA). | Presencial o virtual: formulario estructurado, envío de **fotografías en ayunas** y carga de reporte *InBody* externo. |
| **Privacidad del entrenador mixto** | El gimnasio solo tiene visibilidad sobre los clientes inscritos bajo su empresa y sus propias sucursales. | Si el entrenador también trabaja en un gimnasio, **SEM le sugiere usar una sola cuenta con espacios separados**, asegurándole que **el gimnasio no tiene ningún acceso ni información de sus clientes personales** (aunque también puede crear otra cuenta si lo prefiere). |

## Landing Page Oficial de SEM: Contacto Asistido y Aprobación en Super-Admin

La **Landing Page Oficial de SEM** es el portal comercial de nuestra marca donde tanto las **empresas/cadenas de gimnasios** como los **entrenadores personales individuales** dejan sus datos para contactar con el personal de **SEM** y solicitar la aplicación y nuestros servicios (manteniendo cerrado el registro libre de usuarios sueltos para entrenar solos):

1. **Solicitud Asistida para Plan Cadenas y Gimnasios:**
   - **Contacto directo con el personal de SEM:** El gimnasio o cadena deja su solicitud en la Landing Page Oficial; **el personal de SEM los contacta directamente** para irles solicitando paso a paso su Libro de Marca (o solo su logotipo si no tienen PDF), sus sedes y sus requerimientos, escalando el plan según **cantidad de sedes/sucursales** y **volumen de miembros**.
   - **Adaptación de su Libro de Marca y Aprobación:** Nuestro equipo carga ese material en la [Consola Super-Admin de SEM](../06-Interfaz-Empresa-y-Operacion/consola-super-admin-sem-y-marca-ia.md), donde el Estudio de Marca calcula en código matemático exacto la normalización `OKLCH`, la validación de contraste WCAG AA y el filtro `<feColorMatrix>` (con extracción opcional por IA solo si el gimnasio entrega un PDF de Libro de Marca), aplica el candado de diseño controlado solo por nosotros, genera la ruta PWA propia `/g/:slug` con sello *"Powered by SEM"*, lo aprobamos y les enviamos su enlace de activación.
   - **El Gimnasio Oficial "SEM" como Gimnasio Real #1:** Dentro de la plataforma, **SEM** viene creado por defecto como el **Gimnasio Real #1** con su estética *Wabi-Sabi* original (papel Washi, Tinta y Terracota), operando con entrenadores reales y clientes reales.
   - **Integración de clientes por el gimnasio:** Cada gimnasio integra a sus propios usuarios (por **Excel / CSV** con *upsert* por cédula o registro directo de la sucursal: `nombre, cédula, edad`).
2. **Solicitud para Plan Entrenadores Personales:**
   - **Cómo solicitan el servicio:** El entrenador individual solicita su plan directamente desde la Landing Page Oficial de **SEM** (por tramos de clientes activos: *hasta 10*, *hasta 30*, *ilimitado*), sube sus certificaciones, y tras nuestra aprobación en el Super-Admin recibe su acceso para integrar a sus clientes y llevar su **control manual de pagos** (SINPE Móvil, transferencia o efectivo, marcado directamente por el entrenador sin intervención de IA).
3. **Portabilidad del historial a decisión del cliente:**
   - Si un cliente que ya estaba en **SEM** pasa del plan de un gimnasio a otro gimnasio o al plan de un entrenador personal, **conserva o comparte su historial biomecánico, reportes InBody y fotos del antes/después únicamente si el propio cliente así lo desea**.

## Conectado con

- [Hallazgos clave de las entrevistas con entrenadores](hallazgos-entrevistas-entrenadores.md)
- [Control de acceso y presencia en vivo mediante QR](../06-Interfaz-Empresa-y-Operacion/control-acceso-qr.md)
- [Extensión modular para entrenadores independientes y control de pagos](../06-Interfaz-Empresa-y-Operacion/extension-entrenador-independiente.md)
- [Mapa de módulos técnicos y funcionales del sitio](../07-Marca-Sistema-Visual-y-Arquitectura/mapa-modulos-del-sitio.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 1–18 (adaptación para empresas y entrenadores independientes, flujos de Usuario, Entrenador y Empresa)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.6 (tercera interfaz empresarial, QR y canal de reporte)
- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (entrevista a Laura: atención presencial vs. clientes a distancia en Guanacaste)
- [con respecto a las entrevistas se dijo](../raw/sem/con%20respecto%20a%20las%20entrevistas%20se%20dijo.md) · línea 1 (control de pagos y membresías para entrenadores personales)

[Mapa de Visión y Estrategia](README.md) · [Inicio](../README.md)
