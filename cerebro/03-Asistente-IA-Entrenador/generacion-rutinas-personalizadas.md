---
title: "Generación de rutinas personalizadas con el Agente IA"
area: asistente-ia
type: concept
tags: ["ia", "generacion-rutinas", "prescripcion", "biomecanica"]
status: active
source: "raw/sem/samuel dijo .md"
sources: ["raw/sem/samuel dijo .md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/alex dijo.md", "raw/sem/entrevistas.md"]
---

# Generación de rutinas personalizadas con el Agente IA

## En resumen

- El asistente de IA de **SEM** opera con mentalidad y criterio de entrenador profesional: analiza el perfil integral del atleta antes de proponer un solo ejercicio.
- Cruza cinco fuentes de datos: **antropometría/palancas**, **resultados de tests físicos**, **historial médico**, **disponibilidad real de días por semana** y **objetivo o disciplina deportiva**.
- Produce una propuesta estructurada con calentamiento articular específico, selección de ejercicios adaptada a las palancas del cliente, series, repeticiones, descansos y justificación biomecánica.

## Entradas y salidas del motor de planificación

```
ENTRADAS DEL PERFIL EN SEM                  AGENTE IA BIOMECÁNICO                  SALIDA ESTRUCTURADA (BORRADOR)
┌─────────────────────────────────┐        ┌──────────────────────────┐           ┌──────────────────────────────────┐
│ 1. Antropometría y palancas     │        │ • Obedece directrices    │           │ • Calentamiento específico/día   │
│ 2. Tests físicos (5 patrones)   │        │   escritas del entrenador│           │ • Selección de ejercicios +      │
│ 3. Historial médico / InBody    │───────►│ • Extrae métricas de     │──────────►│   variante alternativa segura    │
│    (manual o foto/PDF con IA)   │        │   InBody (foto/PDF) y    │           │ • Series, reps, descanso y peso  │
│ 4. Días disponibles (ej. 2 a 5) │        │   filtra riesgo articular│           │ • "¿Por qué este ejercicio?"     │
│ 5. Objetivo / Deporte           │        │ • Adapta volumen a días  │           │ • Ejercicios en desbloqueo       │
│ 6. Prompt / Directriz Entrenador│        │   reales disponibles     │           │                                  │
└─────────────────────────────────┘        └──────────────────────────┘           └──────────────────────────────────┘
```

## Reglas de decisión del Agente Entrenador

1. **Co-creación guiada por directrices y plantillas propias del entrenador:** El entrenador cuenta con un campo de indicaciones o chat directo con la IA dentro de la ficha del cliente y además puede **guardar plantillas o bloques propios favoritos** (como calentamientos o estructuras base). Puede pedirle a la IA que tome una de sus plantillas como punto de partida y la adapte a la biomecánica del cliente, conservando siempre la edición manual completa.
2. **Adaptación a las palancas corporales (con prefiltro determinista y candado anti-alucinación en campos opcionales):** Si el perfil indica tren inferior más largo que el superior, brazos largos o cuello corto (ya sea por medida en `cm` o por el selector visual rápido de proporción), la IA prioriza los ejercicios donde esa estructura sea segura. Un **prefiltro en código bloquea los ejercicios contraindicados antes de invocar al modelo** y **prohíbe que la cápsula *"¿Por qué este ejercicio?"* cite cualquier segmento cuyo campo esté vacío (`null`)**.
3. **Prescripción de "Ejercicio alternativo equivalente":** Para evitar que el cliente improvise en sala cuando una máquina está muy ocupada o reportada como dañada, la IA asigna junto a cada ejercicio en máquina una **variante alternativa equivalente** (con mancuernas, polea o peso corporal) ya validada para las palancas del cliente.
4. **Respeto a los límites del test físico y sugerencia de peso base:** Ningún ejercicio incluido en la propuesta puede exigir un rango de movilidad, estabilidad o fuerza base superior al registrado en los tests iniciales, y cada movimiento incluye un peso sugerido/aprobado por el entrenador que sirve de referencia hacia el test de PR del tercer mes.
5. **Adecuación a la disponibilidad real y feedback post-sesión:** Redistribuye la frecuencia según los días reales del cliente (2, 3 o 5 días) y toma en cuenta los **reportes rápidos de sensación, pesos confirmados y molestia articular** que el cliente registra al finalizar cada entrenamiento.

## Conectado con

- [Antropometría y palancas corporales en la selección de ejercicios](../02-Biomecanica-y-Evaluacion/antropometria-y-palancas.md)
- [Batería de tests físicos iniciales](../02-Biomecanica-y-Evaluacion/bateria-tests-fisicos.md)
- [Transparencia pedagógica: el porqué biomecánico de cada ejercicio](transparencia-pedagogica-por-que.md)
- [Reestructuración de rutinas por inasistencia o imprevistos](reestructuracion-por-inasistencia.md)
- [Gobernanza de IA y autoridad final del entrenador](gobernanza-ia-aprobacion-humana.md)

## Fuentes del proyecto

- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 9–14, 48 y 68 (agente especializado con enfoque de entrenador que cruza antropometría, tests físicos y condición del atleta)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 3.1.2 (Asistente de IA Especializado) y sección 3.2.2 (Motor / Agente de IA)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 7–13 y 45 (evaluación, generación de rutinas y seguimiento)
- [entrevistas](../raw/sem/entrevistas.md) · líneas 5 y 12 (programación según días disponibles y adaptación por deporte/objetivo)

[Mapa del Asistente de IA](README.md) · [Inicio](../README.md)
