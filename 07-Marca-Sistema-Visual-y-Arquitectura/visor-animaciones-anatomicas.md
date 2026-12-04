---
title: "Visor de animaciones anatómicas por grupo muscular"
area: diseno-arquitectura
type: concept
tags: ["animaciones-anatomicas", "grupos-musculares", "biomecanica", "visor", "svg"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/samuel dijo .md", "raw/sem/alex dijo.md"]
---

# Visor de animaciones anatómicas por grupo muscular

## En resumen

- Uno de los diferenciadores visuales y pedagógicos más importantes de **SEM** es su **visor de animaciones anatómicas en bucle asociadas a cada ejercicio y grupo muscular**.
- Para proteger el minimalismo *Wabi-Sabi digital* y el principio de ***Ma-ai* (espacio en blanco sin saturación)**, **SEM evita los mapas anatómicos interactivos pesados o saturados**: el filtro por grupo muscular es tipográfico y limpio, y la animación anatómica aparece de forma enfocada dentro de cada ejercicio.
- Cada animación muestra en bucle qué músculo principal y sinergista se activa y cuál es la trayectoria biomecánica correcta, usando arte lineal en tinta (`#252520`) sobre fondo papel (`#F5F3ED`) con el músculo trabajado iluminado en **Terracota (`#A52D23`)**.

## Funciones del componente anatómico en el sitio

| Modo de uso en SEM | Dónde aparece | Cómo interactúa el usuario |
|---|---|---|
| **1. Guía de ejercicio en sesión activa** | Dentro de cada tarjeta de ejercicio en la rutina diaria del cliente. | Reproducción automática en bucle (*loop*) que muestra la fase concéntrica y excéntrica junto a la cápsula *"¿Por qué este ejercicio?"*. |
| **2. Filtro limpio por grupo muscular (sin mapa recargado)** | En la exploración por grupo muscular del cliente y en el catálogo de ejercicios del entrenador. | El usuario filtra mediante etiquetas editoriales limpias (Pectoral, Dorsal, Hombro, Pierna, Core, Cuello) y visualiza las tarjetas de ejercicio con su respectiva animación anatómica en bucle, sin sobrecargar la interfaz con un muñeco 3D interactivo. |
| **3. Indicador de alerta o calentamiento articular** | En el bloque de calentamiento específico del día y en las banderas biomecánicas de la ficha. | Resalta visualmente la articulación que requiere movilidad previa o cuidado especial según los tests físicos del atleta. |

## Reglas visuales del visor anatómico

1. **Coherencia con el sistema Wabi-Sabi digital:** Las siluetas y fibras musculares se representan en trazo de tinta (`#252520`) limpio y técnico, evitando renders genéricos de colores neón que rompan la identidad editorial de **SEM**.
2. **Contraste focal inmediato:** El cuerpo base permanece en trazo neutro mientras que el grupo muscular objetivo destaca con relleno o entramado en **Terracota (`#A52D23`)**, permitiendo que el cliente identifique en menos de un segundo dónde debe sentir el estímulo (mejorando la conciencia corporal detectada como crítica en las entrevistas).
3. **Optimización extrema de UX, batería y red en sala de gimnasio:**
   - **Pre-carga inteligente al escanear el QR:** En el instante en que el cliente escanea su QR en la recepción (donde hay mejor señal o Wi-Fi), la aplicación pre-descarga en caché únicamente las animaciones de los ejercicios de su rutina de hoy y sus variantes equivalentes.
   - **Un solo bucle activo en foco (*Ma-ai*):** Para mantener `60 fps` estables y no gastar batería, **solo se reproduce en bucle la animación del ejercicio actualmente abierto o activo**; las demás tarjetas colapsadas muestran su fotograma estático en tinta y terracota hasta que el usuario las selecciona.
   - **Persistencia local (*Offline-First*):** El estado de la sesión y las animaciones pre-cacheadas funcionan sin interrupciones aunque la señal móvil caiga dentro de la sala de pesas.
4. **Vínculo con el catálogo oficial y solicitud de animaciones para ejercicios privados:** Cada animación está asociada al catálogo estructurado de ejercicios y grupos musculares de **SEM**. Cuando un entrenador no encuentra un movimiento en el catálogo y lo crea de forma **privada solo para él** (sin publicarse globalmente), ese ejercicio muestra la etiqueta *Sin animación oficial* y habilita tanto para el entrenador como para el cliente el botón **"Solicitar animación a SEM"**, enviando la petición al equipo de **SEM** para producir la animación del movimiento e integrar el ejercicio al catálogo oficial para todos los usuarios.

## Repositorios Open-Source para descargar el Rack de Animaciones y dónde ubicarlo en Producción

Para no dibujar cientos de animaciones una por una, **SEM** utiliza datasets abiertos de ejercicios que ya incluyen la figura anatómica en movimiento con el grupo muscular resaltado en rojo sobre fondo blanco:

| Repositorio en GitHub | Qué contiene | Por qué encaja en SEM |
|---|---|---|
| **[JahelCuadrado/ExerciseGymGifsDB](https://github.com/JahelCuadrado/ExerciseGymGifsDB)** | **+1,300 GIFs animados en bucle** organizados por grupo muscular, equipo y parte del cuerpo, con metadatos en **español e inglés** listos para descargar o servir por CDN (`jsDelivr`). | Ya trae el cuerpo anatómico en movimiento con el músculo activo en rojo, listo para adaptarse al estilo Wabi-Sabi con una regla CSS. |
| **[yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db)** | **+800 ejercicios en dominio público (`Unlicense`)** en un solo `exercises.json` con músculos primarios/secundarios, equipo, tipo de fuerza (*push/pull*) y fotogramas de inicio/fin. | Ideal como base del catálogo estructurado para que el Agente de IA filtre ejercicios y variantes equivalentes sin restricciones de licencia. |
| **[ExerciseDB/exercisedb-api](https://github.com/ExerciseDB/exercisedb-api)** y **[RepDB/exercise-dataset](https://github.com/RepDB/exercise-dataset)** | Catálogo JSON de +700 a +1,300 ejercicios con instrucciones en español (`ES`), músculos objetivo y equipamiento. | Permite cruzar las instrucciones en español con los GIFs anatómicos del rack. |

### Dónde debe ir ubicado el Rack en el proyecto de código

1. **En este Cerebro (`SEM cerebro`):** No se guardan los archivos pesados de imagen para mantener la bóveda rápida y limpia en Obsidian; aquí queda documentada la especificación y las fuentes.
2. **En el Backend / Base de Datos de Producción (`backend/src/data/exercises-catalog.json` o semilla de base de datos):**
   - Allí se guarda el **JSON maestro del catálogo** (`id`, `nombre_es`, `grupo_muscular_primario`, `musculos_secundarios`, `equipamiento`, `patron_biomecanico`, `animation_url`).
   - El **Agente de IA** consulta este catálogo para asignar siempre un `exercise_id` válido y su **ejercicio alternativo equivalente** del mismo grupo muscular.
3. **En el Frontend de Producción (`frontend/public/animations/exercises/` o vía URL CDN en el JSON):**
   - Si se desea alojar localmente, los GIFs descargados se colocan en `frontend/public/animations/exercises/<id>.gif`.
   - Si se desea mantener el repositorio ultraligero, el componente `< VisorAnatomico />` consume directamente la ruta CDN (`jsDelivr`) apuntando al rack descargado.

### Adaptación automática de los 1,300 GIFs al estilo Wabi-Sabi y a cualquier Libro de Marca (Claro u Oscuro)

Como los GIFs anatómicos de estos repositorios vienen con **fondo blanco**, **líneas grises/negras** y **músculo activo en rojo**:

1. **En el Gimnasio Oficial SEM (Tema *Wabi-Sabi* Claro):** Se aplica el contenedor en **Papel Washi (`--bg-paper: #F5F3ED`)**, `mix-blend-mode: multiply` y `filter: contrast(1.12) saturate(0.85) sepia(0.08)`, logrando trazos en **Tinta (`#252520`)** y músculo activo en **Terracota (`#A52D23`)**.
2. **En Gimnasios Clientes con otros colores o Tema Oscuro (Motor IA de Marca):** Un **filtro SVG dinámico `<feColorMatrix>`** separa matemáticamente el canal rojo del músculo activo para teñirlo al color corporativo de ese gimnasio (azul, verde, dorado, etc.) sin manchar el cuerpo, y adapta la luminancia/transparencia para que funcione perfectamente incluso en gimnasios con identidad visual oscura.
3. **Tarjeta de respaldo para ejercicios privados sin animación:** Cuando un entrenador prescribe un ejercicio creado de forma privada (`🔒 Solo para ti`) que aún está pendiente de integración en Super-Admin, el `< VisorAnatomico />` en la **App del Cliente** muestra automáticamente una **tarjeta limpia de respaldo** (silueta/ícono lineal del grupo muscular en Terracota + indicaciones de técnica y alternativa equivalente) en lugar de mostrar un cuadro vacío o roto.

## Conectado con

- [Batería de tests físicos iniciales](../02-Biomecanica-y-Evaluacion/bateria-tests-fisicos.md)
- [Transparencia pedagógica: el porqué biomecánico de cada ejercicio](../03-Asistente-IA-Entrenador/transparencia-pedagogica-por-que.md)
- [Sesión activa, calentamiento y control de ejecución](../04-Interfaz-Cliente/sesion-activa-y-ejecucion.md)
- [Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai](estetica-wabi-sabi-paleta-tipografia.md)
- [Mapa de módulos técnicos y funcionales del sitio](mapa-modulos-del-sitio.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 3.1.5 (Animaciones Anatómicas por Grupo Muscular), sección 3.2.5 (Visor de Animaciones Anatómicas) y sección 5.1/5.3 (uso de `#A52D23` para grupo muscular activo e ilustraciones en arte lineal)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 31–32, 54 y 74 (animaciones del cuerpo humano asociadas a cada grupo muscular para ubicar qué zona se entrena y cómo se mueve/activa)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 28–30 y 51 (Visor / Reproductor de Animaciones Anatómicas)

[Mapa de Marca y Arquitectura](README.md) · [Inicio](../README.md)
