---
title: "Composición corporal, historial médico y límite ético nutricional"
area: biomecanica
type: concept
tags: ["inbody", "composicion-corporal", "historial-medico", "nutricion", "fotos-avance"]
status: active
source: "raw/sem/entrevistas.md"
sources: ["raw/sem/entrevistas.md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md"]
---

# Composición corporal, historial médico y límite ético nutricional

## En resumen

- **SEM** centraliza en el perfil del cliente las mediciones de composición corporal (*InBody* / bioimpedancia), el registro fotográfico de progreso en ayunas y el historial médico/farmacológico, eliminando los PDFs perdidos en WhatsApp.
- **Privacidad estricta vinculada al entrenador titular y portabilidad opcional:** Las fotografías de antes y después, los datos de salud y el expediente personal del cliente **solo pueden ser vistos por el entrenador asignado a esa persona** (y por el propio cliente), quedando bloqueados para el resto de los entrenadores del gimnasio. Si el cliente cambia de gimnasio o de entrenador dentro de **SEM**, **su historial previo, fotos e InBody solo se conservan y comparten con el nuevo entrenador si el cliente expresamente lo desea**.
- **Ámbito estrictamente de entrenamiento:** El registro inicial y la plataforma se limitan de forma estricta al ámbito del entrenamiento físico y la biomecánica, sin incluir evaluaciones nutricionales ni prescripción de dietas.

## 1. Centralización de composición corporal y registro visual

En lugar de tener documentos dispersos en chats, la ficha del cliente en **SEM** almacena series temporales comparables de:

- **Bioimpedancia / InBody (Ingreso manual o extracción con IA + confirmación visual):** Peso total (`lb`), grasa corporal (`%`), masa musculoesquelética (`lb`), masa muscular total (`lb`), masa ósea (`lb`), agua corporal (`%`), proteínas (`%`), grasa visceral (nivel) y tasa metabólica basal (`TMB` en `kcal/día`), junto con el campo abierto de **Padecimientos**. El sistema permite tanto **escribir los valores manualmente en los campos del formulario** como **subir una fotografía o archivo PDF de la hoja de resultados del InBody para que la IA extraiga y pre-rellene los campos en pantalla**, requiriendo un toque en **"Confirmar datos extraídos"** antes de guardarlos para evitar errores por fotos borrosas o papel doblado.
- **Registro fotográfico de progreso ("Antes y Después"):** Fotografías tomadas en condiciones consistentes (idealmente en ayunas al inicio y al cierre de cada ciclo mensual o de 4–6 semanas). **Tanto el entrenador desde su panel como el propio cliente desde su teléfono pueden subir estas fotografías**, quedando sincronizadas en el perfil personal para evidenciar avances reales más allá de la báscula.

## 2. Historial médico y banderas de seguridad

Antes de que el asistente de IA sugiera cualquier rutina, el perfil debe registrar explícitamente las condiciones de salud identificadas en las entrevistas y validaciones:

| Categoría clínica | Ejemplos reportados en el dominio | Acción preventiva en SEM |
|---|---|---|
| **Lesiones y cirugías previas** | Molestias lumbares, rigidez de rodilla, pinzamiento de manguito rotador, operaciones recientes. | Activa banderas rojas/amarillas en la ficha del cliente y sustituye ejercicios de alto impacto por variantes preparatorias. |
| **Condiciones sistémicas y respiratorias** | Tendencia a hipertensión arterial, asma, rinitis, fatiga cardiovascular temprana. | Modula la intensidad de los descansos, evita maniobras de Valsalva prolongadas y gradúa la progresión cardiovascular (LISS antes que HIIT). |
| **Etapas fisiológicas y medicación** | Postparto / recuperación de embarazo, consumo de medicamentos crónicos. | Ajusta la carga base y exige validación manual del entrenador en suelo pélvico y core. |

## 3. Límite ético y funcional con la nutrición

Tal como se validó en la entrevista con Laura y en el Libro de Marca de **SEM**:

1. **Respeto a la especialidad:** Ni el entrenador ni la IA de **SEM** generan dietas, conteos calóricos clínicos ni diagnósticos médicos.
2. **Integración con el nutricionista:** Si el cliente ya cuenta con seguimiento nutricional, puede subir o registrar las mediciones antropométricas y de composición corporal realizadas por su nutricionista directamente en **SEM**.
3. **Alerta de acompañamiento al mes 2–3:** Cuando un cliente entrena con constancia durante 8–12 semanas pero sus métricas de composición corporal avanzan lentamente por falta de guía alimentaria, el sistema ayuda al entrenador a recomendar formalmente la consulta con un profesional en nutrición.

## Conectado con

- [Hallazgos clave de las entrevistas con entrenadores](../01-Vision-y-Estrategia/hallazgos-entrevistas-entrenadores.md)
- [Batería de tests físicos iniciales](bateria-tests-fisicos.md)
- [Progreso, metas mensuales, eventos y buzón del cliente](../04-Interfaz-Cliente/progreso-metas-y-comunidad.md)
- [Ficha integral del cliente y aprobación de rutinas](../05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md)
- [Libro de marca, identidad y voz de SEM](../07-Marca-Sistema-Visual-y-Arquitectura/libro-de-marca-y-voz.md)

## Fuentes del proyecto

- [entrevistas](../raw/sem/entrevistas.md) · línea 5 (composición corporal, embarazo/operaciones/medicamentos, fotos en ayunas y ética profesional frente a nutrición) y línea 12 (bioimpedancia, presión arterial y zona lumbar)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.5 (centralización de InBody y tests), sección 3.1.1 (asma, rinitis, lesiones) y sección 4.2 (evitar presentar mediciones como diagnósticos médicos)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 11 y 15 (fotos del antes y después al finalizar el mes cargadas en el perfil personal)

[Mapa de Biomecánica y Evaluación](README.md) · [Inicio](../README.md)
