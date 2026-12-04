---
title: "Antropometría y palancas corporales en la selección de ejercicios"
area: biomecanica
type: concept
tags: ["antropometria", "palancas", "prevencion-lesiones", "anatomia"]
status: active
source: "raw/sem/samuel dijo .md"
sources: ["raw/sem/samuel dijo .md", "raw/sem/documento_maestro_del_proyecto_SEM.md"]
---

# Antropometría y palancas corporales en la selección de ejercicios

## En resumen

- Dos personas con el mismo peso y altura experimentan demandas articulares radicalmente distintas según la longitud relativa de sus segmentos corporales (palancas).
- **SEM** registra proporciones antropométricas clave (tren inferior frente a tren superior, longitud de fémur, longitud de brazos y morfología de cuello) para identificar ventajas mecánicas y vulnerabilidades.
- El motor de IA utiliza estas proporciones para adaptar variantes de ejercicio, ajustar rangos seguros y justificarle al cliente por qué su rutina está diseñada para su estructura ósea.

## Variables antropométricas que evalúa SEM

| Segmento / Proporción | Impacto biomecánico en el entrenamiento | Ajuste o recomendación en SEM |
|---|---|---|
| **Tren inferior más largo que el tren superior (fémur largo)** | En sentadilla libre trasera obliga a una mayor inclinación del torso hacia adelante, aumentando el torque de cizalla sobre la zona lumbar. | Priorizar variantes como sentadilla frontal, *goblet squat*, prensa con posición adaptada o elevación de talones, protegiendo la columna lumbar. |
| **Brazos largos respecto al torso** | Ventaja mecánica en tracción desde el suelo (peso muerto convencional), pero recorrido más largo y mayor exigencia sobre el hombro y manguito rotador en empujes (*press* de banca). | Controlar la profundidad y anchura de agarre en empujes, reforzar estabilidad escapular y aprovechar la palanca favorable en bisagras de cadera. |
| **Cuello corto o desbalance cervical** | Mayor susceptibilidad y riesgo de lesión cervical o compresión si el atleta practica deportes de contacto (boxeo, artes marciales, rugby). | Integrar trabajo específico de fortalecimiento isométrico cervical, estabilidad de trapecio/escápula y alertas preventivas según la disciplina deportiva. |
| **Asimetrías o desbalances entre hemisferios** | Compensaciones al mover cargas bilaterales con barra, sobrecargando el lado dominante. | Incluir ejercicios unilaterales con mancuernas o poleas para equilibrar fuerza y estabilidad antes de escalar cargas bilaterales. |

## Del dato antropométrico a la decisión del entrenador

A diferencia de una evaluación estética tradicional que solo mide perímetros para ver si un músculo creció, la **antropometría funcional de SEM** responde una pregunta preventiva: *¿en qué ejercicios este cuerpo tiene ventaja mecánica y en cuáles corre riesgo articular si se le aplica la técnica estándar de plantilla?*

1. **Interruptor de alta (`Alta rápida` vs. `Alta completa con tiempo`) y campos opcionales:** Al registrar o evaluar un usuario, el entrenador puede alternar entre un **alta rápida** (con 3 selectores visuales de palancas en `< 10 s`) o un **alta completa con tiempo**, que despliega la ficha detallada de **mediciones antropométricas y longitudinales de pies a cabeza (`cm`)** —largo del pie, pie, densidad del tobillo, tobillo-rodilla, pantorrilla, rodilla, rodilla-pelvis, muslo, glúteo, cadera, abdomen, pelvis-clavícula, pecho, hombros, ancho de espalda, mano, muñeca, codo-muñeca, antebrazo, bíceps relajado y flexionado, hombro-codo, clavícula-barbilla y densidad del cuello—. **Ningún campo antropométrico específico es obligatorio para guardar la ficha**, permitiendo completar las mediciones progresivamente.
2. **Etiquetado automático de palancas:** Con los campos o selectores que sí fueron completados, el perfil biomecánico calcula y etiqueta automáticamente las **palancas predominantes** y las **banderas de precaución**.
3. **Doble candado en la IA ante datos parciales (cero alucinación):** El asistente de IA cruza las medidas disponibles con los resultados de los tests de movilidad y fuerza, aplicando un prefiltro en código que **prohíbe estrictamente que la cápsula *"¿Por qué este ejercicio?"* mencione cualquier segmento cuyo campo esté vacío (`null`)** y aplica márgenes articulares conservadores en las zonas aún no medidas.

## Conectado con

- [El problema biomecánico y la propuesta de valor de SEM](../01-Vision-y-Estrategia/problema-y-propuesta-valor.md)
- [Batería de tests físicos iniciales](bateria-tests-fisicos.md)
- [Generación de rutinas personalizadas con el Agente IA](../03-Asistente-IA-Entrenador/generacion-rutinas-personalizadas.md)
- [Transparencia pedagógica: el porqué biomecánico de cada ejercicio](../03-Asistente-IA-Entrenador/transparencia-pedagogica-por-que.md)

## Fuentes del proyecto

- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · línea 68 (mediciones antropomórficas: tren inferior más largo, brazos largos y cuello corto en deportes de contacto)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 1 (El Problema Real) y sección 3.1.1 (Diagnóstico, Tests Físicos y Antropometría)

[Mapa de Biomecánica y Evaluación](README.md) · [Inicio](../README.md)
