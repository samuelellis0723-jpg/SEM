---
title: "Registro inicial, bienvenida cálida y acceso directo"
area: cliente
type: guide
tags: ["onboarding", "registro", "bienvenida", "login", "cliente"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/documento_maestro_del_proyecto_SEM.md"]
---

# Registro inicial, bienvenida cálida y acceso directo

## En resumen

- El primer contacto del usuario con **SEM** está diseñado para eliminar la fricción técnica y transmitir calidez humana desde el gimnasio o entrenador hacia la persona.
- El registro inicial solicita únicamente los datos esenciales vinculados al gimnasio (**nombre, cédula y edad**) junto con sus credenciales de acceso.
- Tras el primer ingreso y una breve guía interactiva de uso, los accesos posteriores **omiten pasos repetitivos y llevan al cliente directo al entrenamiento y metas que le corresponden hoy**.

## Recorrido de primera vez (Onboarding)

```
[1. Registro inicial] ──► [2. Bienvenida personalizada] ──► [3. Mini-guía de uso] ──► [4. Botón "Iniciar"]
 (Nombre, cédula, edad     (Mensaje cálido del gym/          (Cómo ver la rutina,      (Entrada al perfil y
  y credenciales)           entrenador que genera confianza)  marcar series y llamar)   rutina del día)
```

### Detalle de cada etapa

1. **Integración exclusiva a través de un Gimnasio o Entrenador (sin usuarios sueltos):**
   - En **SEM** ninguna persona puede meterse sola a la página para entrenar por su cuenta: **todo usuario debe estar integrado dentro del plan de un gimnasio o dentro del plan de un entrenador personal**.
   - Los gimnasios (o cadenas como *Smart Fit* o *Gold's Gym*) son quienes integran a sus clientes, ya sea cargando su lista mediante **Excel / CSV** o habilitándoles el registro con los datos del gimnasio (**nombre completo, número de identificación/cédula y edad**) y entregándoles su cuenta y contraseña.
   - En **Entrenador Individual**, al dar de alta al usuario desde Web se generan automáticamente su **perfil/usuario (`@sem.fit`)**, su **contraseña temporal** y un **`QR de Acceso a la PWA`** con enlace directo de primer ingreso (token de invitación). Al escanearlo, el cliente instala la PWA, entra sin fricción y puede elegir su contraseña personal (distinto al **`QR de Entrada / Asistencia`** que usa luego en sala).
   - Por defecto, **el gimnasio le otorga su entrenador asignado**, pero **si el cliente lo solicita, puede escoger con qué entrenador del gimnasio desea trabajar**.
2. **Bienvenida personalizada con calidez:** Inmediatamente después del registro, **SEM** muestra una pantalla de bienvenida en nombre del gimnasio y su equipo, redactada con el tono cercano y alentador del Libro de Marca (*"Tu proceso, con propósito"*) para reducir la intimidación típica del primer día de gimnasio.
3. **Guía rápida de navegación e instalación en 1 toque (PWA):** Una breve introducción visual explica los tres pilares de su pantalla (cómo iniciar su rutina diaria, cómo consultar las animaciones y el porqué de cada ejercicio, y cómo usar el botón para llamar a su entrenador) e invita al usuario con un botón simple a **instalar el icono de SEM en la pantalla de inicio de su teléfono** (funcionando como App móvil a pantalla completa sin tener que ir a la App Store o Play Store).
4. **Botón "Iniciar", Estado de Día Cero y acceso directo recurrente:**
   - Al presionar **"Iniciar"**, el cliente entra a su perfil.
   - **Estado de "Día Cero" (antes de su primera rutina aprobada):** Si el cliente acaba de ser integrado por el gimnasio o entrenador y aún no tiene un plan con estado **`Plan Aprobado por el Entrenador`** (por ejemplo, si el borrador sigue en **`Propuesta de IA`**), la app **nunca le muestra la propuesta de IA**; en su lugar le muestra la tarjeta de su entrenador asignado, el **calendario integrado para reservar su cita de evaluación inicial** (o subir su *InBody* y fotos en ayunas si es modalidad virtual) y los eventos del gimnasio.
   - **Visitas posteriores y Selector de Entorno al Ingresar:** Una vez aprobada su rutina, en todas las visitas siguientes el usuario ya no vuelve a pasar por pantallas de bienvenida. Si el cliente está inscrito en más de un espacio (por ejemplo, en un gimnasio y además con un entrenador personal, o en dos gimnasios), apenas ingresa le aparece la misma pantalla limpia de selección (**`[Nombre del Gimnasio]`** / **`[Entrenamiento Personal]`** → **`[Continuar]`**), y entra directo a lo que le toca entrenar hoy.

## Conectado con

- [Sesión activa, calentamiento y control de ejecución](sesion-activa-y-ejecucion.md)
- [Progreso, metas mensuales, eventos y buzón del cliente](progreso-metas-y-comunidad.md)
- [Libro de marca, identidad y voz de SEM](../07-Marca-Sistema-Visual-y-Arquitectura/libro-de-marca-y-voz.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 4–11 (Registro por primera vez: nombre, cédula, edad, bienvenida personalizada para dar calidez y confianza, pequeña guía de uso, botón Iniciar e ingreso directo en visitas posteriores)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 4.1 y 4.2 (Voz cercana, serena y alentadora)

[Mapa de la Interfaz del Cliente](README.md) · [Inicio](../README.md)
