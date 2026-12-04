---
title: "Ficha integral del cliente y aprobación de rutinas"
area: entrenador
type: guide
tags: ["ficha-cliente", "aprobacion-rutinas", "notas-entrenador", "edicion", "entrenador"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md", "raw/sem/con respecto a las entrevistas se dijo.md"]
---

# Ficha integral del cliente y aprobación de rutinas

## En resumen

- La interfaz de planificación y expediente del entrenador se adapta ergonómicamente al dispositivo: en **PWA Móvil ("Modo Piso")** al tocar un cliente abre primero una **Micro-Tarjeta Táctica de 1 Pulgar** (banderas rojas en Terracota `#A52D23`, nota de trato humano y ajuste rápido de peso/variante en 1 toque), mientras que en **Desktop / Laptop / Tablet ("Modo Estudio")** presenta primero un **Perfil de Cliente limpio** (resumen 2×2, botones *InBody* y *Mediciones*, y *Mesociclos / Prescripciones*) y un **Editor Táctil de Prescripción** con libertad total de edición.
- Para que el entrenador no tenga que empezar desde cero ni abandonar su forma de trabajar, la pestaña **`Prescripción`** soporta planificación por **Mesociclos (4–6 semanas)**, **Microciclos (semanal)** o **Sesión directa** bajo el marco **FITT-VP + RIR/RPE/Tempo**, permite **importar rutinas que el entrenador ya tenga en Excel** (la IA las acomoda en las casillas y propone mejoras opcionales según el perfil del cliente) y reúne pendientes en la **Bandeja Central (`Por Aprobar / Bandeja IA`) con Vista de Diferencias (Diff Biomecánico)**.
- El editor de rutina otorga **libertad total al entrenador** para editar casillas directas (`EJERCICIO | SERIE | KG | REPES` + tiempo/descanso/RIR/tempo), buscar y añadir ejercicios por nombre, y conversar con un **Copiloto IA bajo demanda** (responde únicamente cuando el entrenador le escribe en el chat o pulsa una acción, evitando ruido y consumo innecesario de tokens), respetando cualquier ejercicio donde el entrenador active el **candado opcional (`🔒 Fijar ejercicio`)** y ofreciendo siempre **`"Descartar propuesta y mantener plan actual"`**.

## Secciones de la ficha integral del cliente

| Sección de la ficha | Contenido para el entrenador | Acciones disponibles |
|---|---|---|
| **0. Micro-Tarjeta Táctica de 1 Pulgar (Por defecto en Móvil en Sala)** | Muestra en una sola tarjeta compacta las **banderas articulares rojas**, la **nota privada de trato humano** y el **ejercicio activo del cliente hoy**. | Ajustar con 1 toque **`[ - / + Peso de hoy ]`**, **`[ Cambiar a variante equivalente ]`** o **`[ + Nota rápida por voz/chip ]`** sin quitar la vista del cliente (con botón para abrir la ficha completa). |
| **1. Resumen biomecánico y banderas de riesgo** | Proporciones antropométricas (fémur, brazos, cuello), limitaciones de movilidad/estabilidad, lesiones previas y condiciones médicas. | Actualizar tests físicos (con chips táctiles sin teclado en móvil) o agregar nuevas restricciones articulares. |
| **2. Evolución corporal y archivo visual (Acceso exclusivo del titular)** | Comparativa histórica de *InBody* (% grasa, masa muscular, agua, densidad ósea) y galería de fotos de antes y después por ciclo, **visibles únicamente para el entrenador asignado a ese cliente** y nunca para otros entrenadores. | Ingresar mediciones manualmente o **subir foto/PDF de la hoja InBody para que la IA pre-rellene los campos y confirmarlos con 1 clic**, y cargar/revisar fotografías de control. |
| **3. Anotaciones privadas del entrenador (`Notas del cliente`)** | Observaciones cualitativas sobre estilo de comunicación, motivación, hábitos y preferencias personales del cliente (ej. *"Le gusta conversar bastante"*). **Llevan distintivo `🔒 Privado · Solo lectura del entrenador`, no son leídas ni procesadas por la IA y nunca se envían a la App del Cliente.** | Agregar, consultar o eliminar notas internas de acompañamiento humano tanto en Web como en PWA. |
| **4. Bandeja Diff, gestor de rutina, plantillas propias, desbloqueos y copiloto IA** | Vista comparada con **Diff Biomecánico** (qué cambió la IA y por qué), biblioteca de **plantillas o bloques favoritos del entrenador**, **ejercicios restringidos o listos para desbloquear** (alimentados por los micro-sellos de sala) y **chat de indicaciones con la IA**. | **`[ Aprobar y publicar plan ]`**, **`[ Editar con candado manual ]`** o **`[ Descartar propuesta y mantener plan actual ]`**. |

## Flujo de co-creación, importación Excel, edición libre y aprobación

1. **Importación de rutinas desde Excel con acomodo y mejora sugerida por IA:** Si el entrenador ya posee rutinas en hojas de cálculo (`.xlsx` / `.csv`), puede **importar el archivo Excel directamente a SEM**. La IA analiza el archivo, **acomoda cada ejercicio, serie, carga, repetición y descanso en las casillas editables**, empareja los nombres con el catálogo oficial (para conservar su animación anatómica en bucle) y presenta de forma no invasiva una **propuesta opcional de mejora biomecánica** adaptada a las palancas y banderas articulares del cliente.
2. **Edición táctil libre, jerarquía unificada Web/PWA, `+ Añadir día`, buscador por nombre y creación privada de ejercicios:** Tanto la Web como la PWA comparten la misma jerarquía **`mesocycles → weeks → days`** y permiten agregar días de entrenamiento (**`+ Añadir día`** / **`+ Día`**). Dentro de cada día, el entrenador edita directamente las casillas (`EJERCICIO | SERIE | KG | REPES` + RIR/Tempo/Descanso) con un botón protagonista **`+ Añadir ejercicio`** que incluye **buscador instantáneo por nombre** (además del filtro tipográfico por grupo muscular) y sus plantillas favoritas. Si un ejercicio no existe en el catálogo, el entrenador puede **crearlo en forma privada (`🔒 Solo para ti`)** —sin publicarse al catálogo global de otros entrenadores—; como dicho movimiento aún no cuenta con animación oficial, **el entrenador o su cliente pueden solicitar a SEM la integración de la animación y del ejercicio** para que el equipo de SEM lo incorpore al catálogo oficial para todos desde Super-Admin. Al añadir un ejercicio suelto del catálogo, el sistema pre-carga al instante su **ejercicio alternativo equivalente** y descripción desde el catálogo base en código (`$0` tokens), ofreciendo un botón opcional **`Personalizar "¿Por qué?" con IA`** si el entrenador lo desea.
3. **Copiloto IA bajo demanda, Candado opcional (`🔒`) y Chat unificado estilo WhatsApp:** El Copiloto IA en el chat lateral responde **bajo demanda** cuando el entrenador le escribe una indicación o pulsa una acción (sin disparar llamadas automáticas por cada tecla), respetando cualquier fila con **candado opcional (`🔒`)**. Además, la Web y la PWA comparten un **Chat unificado estilo WhatsApp con notas de voz (`🎙`)**: en modo **Gimnasio** conecta con el equipo de sede, y en modo **Entrenador Individual** conecta directamente con sus clientes y con Soporte SEM.
4. **Aprobación final:** Al confirmar la aprobación, el estado pasa de **Propuesta de IA** a **Plan Aprobado por el Entrenador** y se sincroniza al instante con la interfaz del cliente.

## Conectado con

- [Composición corporal, historial médico y límite ético nutricional](../02-Biomecanica-y-Evaluacion/composicion-corporal-y-salud.md)
- [Reestructuración de rutinas por inasistencia o imprevistos](../03-Asistente-IA-Entrenador/reestructuracion-por-inasistencia.md)
- [Gobernanza de IA y autoridad final del entrenador](../03-Asistente-IA-Entrenador/gobernanza-ia-aprobacion-humana.md)
- [Alertas de fin de ciclo y agenda de reevaluación](alertas-ciclo-y-renovacion.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 3.1.3 (Consulta de perfil integral del cliente, anotaciones personales del entrenador sobre el cliente y gestión/aprobación de rutinas)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 15 (edición de control de usuarios, subida de fotos de avance que se reflejan en el perfil del cliente y especificación de qué ocupan y sus objetivos personalizados)
- [con respecto a las entrevistas se dijo](../raw/sem/con%20respecto%20a%20las%20entrevistas%20se%20dijo.md) · línea 1 (confirmación del entrenador sobre los ajustes semanales propuestos por la IA)

[Mapa de la Interfaz del Entrenador](README.md) · [Inicio](../README.md)
