---
title: "Interfaz Super-Admin de SEM y adaptación de Libro de Marca con IA"
area: empresa
type: pattern
tags: ["super-admin", "libro-de-marca", "ia", "theming", "multiempresa", "sem"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md", "raw/sem/samuel dijo .md"]
---

# Interfaz Super-Admin de SEM y adaptación de Libro de Marca con IA

## En resumen

- **SEM** es la marca creadora de la tecnología y las interfaces (y opera simultáneamente como un **gimnasio real insignia con entrenadores y clientes reales** bajo su estética original *Wabi-Sabi digital*, preparándose para convertirse también en un gimnasio físico propio).
- Para trabajar con múltiples empresas y cadenas de gimnasios, la plataforma cuenta con una **"Interfaz de Nosotros" (Consola Super-Admin de SEM)** exclusiva para **Samuel / el equipo creador de SEM**.
- Desde esta consola central, **SEM** registra, configura y aprueba a cada gimnasio o cadena nueva, utilizando un **Agente de IA de Libro de Marca** que adapta automáticamente los colores, logotipo, tipografías, textos de bienvenida y el tinte del músculo activo en las animaciones para que la aplicación quede acorde al Libro de Marca de esa empresa, manteniendo siempre un sello discreto de **"Powered by SEM"** y la estructura espacial *Ma-ai*.

## 1. El Doble Rol de SEM en la Plataforma

| Entidad dentro del sistema | Cómo opera en producción | Identidad visual aplicada |
|---|---|---|
| **1. Gimnasio Oficial "SEM" (Sede Insignia Real)** | Funciona dentro de la plataforma como un **gimnasio real completo** con entrenadores reales, clientes reales, rutinas biomecánicas, cola en vivo y acceso por QR/huella, sirviendo tanto para operar y demostrar todas las funciones en vivo como para el futuro gimnasio físico **SEM**. | **Libro de Marca Oficial de SEM (*Wabi-Sabi digital*):** Fondo papel Washi (`#F5F3ED`), superficie (`#FAF9F5`), Tinta (`#252520`), Terracota / Sello (`#A52D23`) y Oliva (`#45624A`). |
| **2. Gimnasios y Cadenas Clientes (ej. *Smart Fit*, *Gold's Gym* o gimnasios locales)** | Empresas registradas y aprobadas desde la **Interfaz Super-Admin de SEM** que reciben su propio entorno aislado con su cartera de clientes y entrenadores. | **Libro de Marca propio del gimnasio** (configurado con ayuda de la IA en el Super-Admin) + sello discreto **"Powered by SEM"** y presencia de su logo en el selector inicial de entorno. |

## 2. Flujo Concierge desde la Landing Page Oficial hasta la Aprobación en Super-Admin

```
1. CONTACTO EN LANDING OFICIAL SEM     2. ATENCIÓN DEL PERSONAL DE SEM + IA (SUPER-ADMIN)    3. APROBACIÓN Y ENTREGA
┌──────────────────────────────┐      ┌────────────────────────────────────────────┐      ┌─────────────────────────────┐
│ • Gimnasios, cadenas y       │      │ • El personal de SEM contacta al cliente y │      │ • Vista previa + Semáforo   │
│   entrenadores dejan sus     │      │   le va solicitando los insumos (Libro de  │      │   de contraste WCAG AA      │
│   datos de contacto en la    │─────►│   Marca o logo, sedes, certificaciones)    │─────►│ • Clic en [Aprobar y Activar│
│   Landing Page Oficial de SEM│      │ • Nuestro equipo carga el logo/PDF en el   │      │ • Genera ruta /g/:slug con  │
│ • La solicitud entra a la    │      │   Estudio IA del Super-Admin (normalizando │      │   manifest PWA propio y     │
│   Bandeja del Super-Admin    │      │   colores en OKLCH y filtro <feColorMatrix>│      │   enlace de activación 48 h │
│   (Estado: Pendiente)        │      │   para GIFs en tema claro u oscuro)        │      │   copiable para WhatsApp    │
└──────────────────────────────┘      └────────────────────────────────────────────┘      └─────────────────────────────┘
```

### Ciclo de Estados de una Solicitud / Tenant en Super-Admin
`Pendiente` → `En Contacto / Recopilación` (personal de SEM solicitando logo, sedes o certificaciones) → `En Configuración de Marca IA` → `Aprobado / Activo` → `Suspendido` (pausa el acceso con un aviso para contactar a SEM, **conservando 100 % intactos los datos e historiales biomecánicos de los clientes** para reactivación o migración) / `Rechazado`.

- **Identidad visual para Entrenadores Personales Independientes:** Por defecto heredan el **Libro de Marca oficial *Wabi-Sabi* de SEM** (con su nombre, foto/logo y sello de *Entrenador Verificado* en la cabecera), ofreciendo la adaptación a un Libro de Marca propio únicamente como un **extra opcional** si el entrenador lo solicita al personal de SEM.

## 3. Qué contiene la "Interfaz de Nosotros" (Consola Super-Admin de SEM)

1. **Aislamiento Total de Roles (`PLATFORM_SUPER_ADMIN` vs. `Gimnasio Oficial SEM #1`):**
   - El **Gimnasio Oficial SEM (`sem-flagship`)** viene creado por defecto como el **Gimnasio Real #1** (con estética *Wabi-Sabi* original, entrenadores reales y clientes reales), pero está **totalmente aislado** a nivel de permisos igual que cualquier gimnasio cliente (su tablet de recepción con PIN jamás puede acceder a la Consola Super-Admin).
   - La **Consola Super-Admin ("Nosotros")** vive en su propia ruta y rol exclusivo (`PLATFORM_SUPER_ADMIN`), con botón explícito para ingresar a gestionar o dar soporte a cualquier gimnasio.
2. **Bandeja de Contacto Asistido (Concierge) + Panel Maestro Global:**
   - Recibe las solicitudes ligeras de contacto enviadas desde la **Landing Page Oficial de SEM** (tanto de empresas/gimnasios como de entrenadores individuales) para que el personal de SEM los contacte y les solicite sus materiales paso a paso.
   - Muestra el listado maestro de todos los gimnasios/cadenas y entrenadores activos, indicando **cuántas sedes**, **cuántos entrenadores** y **cuántos clientes activos** tiene cada uno, con control de cuotas/tramos contratados.
3. **Estudio de Marca (Motor Matemático `OKLCH` + WCAG AA + `<feColorMatrix>` y extracción IA opcional para PDF):**
   - El personal de SEM sube **solo la imagen del logotipo** y selecciona los colores corporativos, o sube de forma opcional un **Libro de Marca en PDF** (único caso donde se invoca a la IA para extraer paleta y redactar borrador de bienvenida).
   - **Normalización matemática en espacio `OKLCH` y colores semánticos intocables:** El motor matemático en código (`$0` tokens) conserva el matiz del gimnasio ajustando luminosidad y saturación a un acabado editorial legible, muestra un **semáforo automático de contraste WCAG AA ($\ge 4.5:1$)** y mantiene **intocables** los colores semánticos del sistema (`--status-olive` éxito, ámbar alerta y rojo clínico de dolor).
   - **Compatibilidad de los +1,300 GIFs en temas claros y oscuros:** El cálculo matemático genera dinámicamente un **filtro SVG `<feColorMatrix>`** que separa el canal rojo del músculo activo para teñirlo al color de acento del gimnasio sin manchar las líneas del cuerpo, funcionando tanto sobre fondo papel claro como en gimnasios con identidad oscura.
4. **Candado de Prestigio Visual, Manifiesto PWA por Gimnasio (`/g/:slug`) y Entrega de Acceso:**
   - **Diseño bloqueado solo para Super-Admin:** Una vez aprobado, ningún encargado de gimnasio puede alterar colores ni tipografías; y se mantiene siempre el sello discreto **"Powered by SEM"**.
   - **PWA dinámica por gimnasio:** Cada gimnasio aprobado recibe su ruta única (`/g/sem-oficial`, `/g/nombre-gimnasio`) que sirve un `manifest.webmanifest` dinámico con el **logo, nombre y colores propios del gimnasio** al instalar la app en 1 toque.
   - **Enlace de activación (48 h) y fusión de Entrenador Mixto:** Al pulsar **`[ Aprobar y Activar ]`**, se genera un enlace único de activación enviado por correo y **copiable en 1 clic para WhatsApp**. Si el correo/cédula del entrenador ya existe en un gimnasio de SEM, en vez de dar error de duplicado, **adjunta automáticamente `"Mi lista de clientes personales"` a su cuenta unificada** (la cual conmuta automáticamente al tema oficial *Wabi-Sabi* de SEM cuando entra a su espacio privado).
5. **Cola de Solicitudes de Ejercicios y Animaciones Globales:**
   - Recibe las solicitudes enviadas por entrenadores o clientes cuando crean un ejercicio propio privado (`🔒 Solo para ti`) y pulsan **`✦ Solicitar animación a SEM`**.
   - Permite al equipo de **SEM** revisar el nombre, grupo muscular y descripción técnica, adjuntar la animación oficial (GIF/SVG con filtro Terracota) y aprobar con 1 clic su publicación al **catálogo global de ejercicios** para todos los entrenadores.

## Conectado con

- [Modelo híbrido: Gimnasios B2B y Entrenadores Independientes](../01-Vision-y-Estrategia/modelo-hibrido-b2b-independiente.md)
- [Métricas de ocupación, personal y fechas de registro](metricas-ocupacion-y-personal.md)
- [Libro de marca, identidad y voz de SEM](../07-Marca-Sistema-Visual-y-Arquitectura/libro-de-marca-y-voz.md)
- [Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai](../07-Marca-Sistema-Visual-y-Arquitectura/estetica-wabi-sabi-paleta-tipografia.md)
- [Mapa de módulos técnicos y funcionales del sitio](../07-Marca-Sistema-Visual-y-Arquitectura/mapa-modulos-del-sitio.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 4 (Libro de Marca de SEM) y sección 5 (Sistema Visual por tokens CSS adaptables)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 2, 7 y 17–18 (adaptación para distintas empresas, bienvenida personalizada del gimnasio al usuario y control empresarial)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 56–65 (Sistema de Diseño basado en paleta y variables de tema)

[Mapa de Administración y Operación](README.md) · [Inicio](../README.md)
