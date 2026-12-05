---
title: "Batería de tests físicos iniciales"
area: biomecanica
type: guide
tags: ["tests-fisicos", "movilidad", "estabilidad", "fuerza-base", "evaluacion"]
status: active
source: "raw/sem/entrevistas.md"
sources: ["raw/sem/entrevistas.md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/alex dijo.md", "raw/sem/samuel dijo .md"]
---

# Batería de tests físicos iniciales

## En resumen

- Todo cliente que ingresa a **SEM** —tenga cero experiencia o lleve tres años entrenando— pasa por una evaluación física inicial ágil antes de recibir su primera rutina.
- La batería combina **evaluación de patrones de movimiento** (movilidad, flexibilidad, estabilidad y conciencia corporal) con un **test submáximo de fuerza base en 5 patrones fundamentales**.
- Los resultados detectan limitaciones articulares o desbalances musculares para bloquear temporalmente ejercicios riesgosos y asignar trabajo correctivo.

## 1. Evaluación cualitativa de patrones y movilidad

Siguiendo la metodología validada en entrevistas con entrenadores, la primera parte del diagnóstico se realiza a **peso corporal o con cargas muy bajas** para observar cómo se mueve realmente la persona:

- **Flexibilidad y movilidad articular:** Rango de movimiento en hombros (manguito rotador), cadera, rodillas y dorsiflexión de tobillo.
- **Estabilidad y control motor:** Capacidad de mantener la alineación de rodillas, pelvis y columna lumbar durante el movimiento dinámico.
- **Conciencia corporal:** Capacidad del cliente para activar el grupo muscular indicado y comprender las instrucciones técnicas del entrenador.
- **Desbalances musculares:** Diferencias notables de control o rango entre el lado izquierdo y el derecho.

## 2. Catálogo seleccionable de tests físicos y apartado "Tests por realizar"

En lugar de imponer una batería rígida a todos los usuarios, el entrenador selecciona mediante **tarjetas interactivas (*cards* multi-selección)** exactamente qué pruebas realizará con cada cliente. Las pruebas elegidas aparecen automáticamente en el **Perfil del Cliente** dentro del apartado **`Tests por realizar`** (con estado *Pendiente* o *Completado ✓*); al hacer **doble clic** (o tocar *Abrir* en tablet) sobre cualquier tarjeta, se abre su **formulario dedicado con cálculos automáticos** para registrar los datos en segundos:

| Test físico seleccionable | Protocolos / datos y cálculos automáticos en SEM |
|---|---|
| **PAR-Q / Anamnesis** | Cuestionario de aptitud física (7 preguntas clave), antecedentes y padecimientos. |
| **Signos vitales basales** | Frecuencia cardíaca en reposo (`lpm`) y presión arterial (`mmHg`) para seguridad previa (ACSM). |
| **Medidas antropométricas** | Ficha completa de 24 longitudes y perímetros de pies a cabeza (en `cm`). |
| **Composición corporal** | Bioimpedancia / *InBody* (peso `lb`, grasa `%`, músculo, hueso, agua, proteínas, grasa visceral y TMB). |
| **IMC e índice cintura-cadera** | Cálculo automático en vivo de IMC e ICC a partir de peso, altura, cintura y cadera. |
| **Evaluación postural** | Revisión de los 5 puntos de la cadena cinética (pies, rodillas, pelvis, hombros y cabeza/cervical). |
| **Test de movilidad** | *Sit and Reach* (`cm`), *Thomas* (Izq/Der), *Apley* (hombros) y *Overhead Squat*. |
| **Test de fuerza** | *1RM* directo o **estimado automáticamente desde 5RM (fórmula de Epley)** en patrones clave. |
| **Test de resistencia muscular** | *Push-ups* (reps), dominadas (reps) y plancha frontal (segundos). |
| **Test cardiovascular** | *Cooper* (distancia 12 min → `VO2max` estimado) y *Ruffier-Dickson* (`P0/P1/P2` → índice automático). |
| **Test de potencia** | *Sargent Jump* (salto vertical `cm`) y *Broad Jump* (salto horizontal `cm`). |
| **Test de estabilidad** | *FMS* (`/21`), *Sorensen* (`s`) y *Side Plank* (Izq vs. Der para detectar asimetría). |
| **Test de equilibrio y propiocepción** | *Sentadilla unipodal*, *BESS* y *Y-Balance* (Izq vs. Der, protocolo NASM/NSCA). |
| **Test de agilidad y velocidad** | *T-Test* (`s`) y *Pro-Agility 5-10-5* (`s`) para perfiles deportivos (NSCA). |

## 3. Evaluación submáxima de fuerza base (Los 5 patrones)

En lugar de exponer a un cliente nuevo a un test de fuerza máxima (1RM) que podría lesionarlo, **SEM** estructura un test inicial **submáximo** (por ejemplo, series controladas de ~7 repeticiones en hasta 3 intentos con mancuernas o cargas moderadas) sobre cinco patrones de movimiento fundamentales:

| Patrón fundamental | Ejercicio de referencia en el test | Qué evalúa en SEM |
|---|---|---|
| **1. Empuje superior (Press)** | Press con mancuernas o barra ligera | Fuerza base de pectoral/hombro/tríceps y estabilidad escapular. |
| **2. Tracción superior (Jalón)** | Jalón o remo controlado | Fuerza de dorsal/bíceps, retracción escapular y postura torácica. |
| **3. Dominante de rodilla (Sentadilla)** | Sentadilla a peso corporal o con mancuernas | Movilidad de cadera/tobillo, estabilidad de rodilla y control de torso según longitud de fémur. |
| **4. Dominante de cadera (Peso muerto)** | Bisagra de cadera / peso muerto con mancuernas | Control lumbo-pélvico, flexibilidad de isquiosurales y fuerza de cadena posterior. |
| **5. Estabilidad central y control** | Estabilidad de core / patrón complementario | Capacidad de transferir fuerza y proteger la zona lumbar bajo carga. |

## 3. Flexibilidad de registro y modalidad presencial o virtual

- **Campos opcionales y guardado progresivo:** La evaluación inicial puede durar todo lo que el entrenador considere necesario para medir bien al atleta, pero **el formulario no exige llenar todos los campos de golpe**. El entrenador registra los tests y medidas pertinentes al caso y el sistema procesa el perfil con la evidencia disponible.
- **Captura en sala 100 % sin teclado desde la PWA móvil:** Para que el entrenador nunca deje de mirar la postura del cliente mientras lo evalúa en el piso del gimnasio, la vista móvil presenta **chips tocables de 1 toque por articulación** (*Óptimo / Limitado / Dolor → Bloquear*, *Valgo de rodilla*, *Falta movilidad hombro*) y **botones grandes (`- / +`)** para registrar el peso y las repeticiones de los 5 ejercicios submáximos (además de activar automáticamente el sub-estado `"En Evaluación Presencial"` para desviar llamadas de la cola a otros entrenadores libres).
- **En gimnasio presencial:** El entrenador ejecuta la batería de tests directamente en sala y registra los hallazgos en la ficha biomecánica de **SEM**.
- **A distancia / virtual:** Cuando el cliente entrena en otra ubicación, completa el formulario diagnóstico estructurado en **SEM**, adjunta su evaluación corporal (*InBody*) y sube sus fotografías de control para que el entrenador diseñe la fase de adaptación segura.

## Conectado con

- [Hallazgos clave de las entrevistas con entrenadores](../01-Vision-y-Estrategia/hallazgos-entrevistas-entrenadores.md)
- [Antropometría y palancas corporales en la selección de ejercicios](antropometria-y-palancas.md)
- [Composición corporal, historial médico y límite ético nutricional](composicion-corporal-y-salud.md)
- [Periodización por fases y desbloqueo de ejercicios](periodizacion-y-desbloqueo.md)

## Fuentes del proyecto

- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (protocolo de Laura: evaluación biomecánica sin peso/peso bajo, conciencia corporal y 5 ejercicios básicos de fuerza submáxima con ~7 repeticiones / 3 intentos) y línea 12 (evaluación práctica inicial de Juan Diego)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 3.1.1 (Diagnóstico, Tests Físicos y Antropometría)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 2–5 y 43 (Módulo de Evaluación y Registro de Tests Físicos)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 4–7 y 68 (cruce de tests físicos con antropometría)

[Mapa de Biomecánica y Evaluación](README.md) · [Inicio](../README.md)
