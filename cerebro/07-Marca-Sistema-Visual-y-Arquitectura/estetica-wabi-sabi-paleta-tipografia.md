---
title: "Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai"
area: diseno-arquitectura
type: guide
tags: ["wabi-sabi", "paleta", "tipografia", "ma-ai", "vagabond", "design-system"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/samuel dijo .md", "raw/sem/alex dijo.md"]
---

# Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai

## En resumen

- La dirección estética de **SEM** fusiona la **calidez editorial del Libro de Marca** con el **Minimalismo Expresivo / Neo-Asiático (*Wabi-Sabi digital* inspirado en *Vagabond*)**.
- Utiliza una paleta **Claroscuro Editorial** dominada por tonos papel de arroz (*washi* `#F5F3ED` y superficie `#FAF9F5`), negro tinta profundo (`#252520`) y un acento medido en **Terracota / Sello oriental (`#A52D23`)**.
- Aplica el concepto marcial de ***Ma-ai*** (espacio sagrado): márgenes amplios, respiración visual y una sola idea principal por vista sin saturar la pantalla.

## 1. Tokens oficiales de color (Claroscuro Editorial)

| Token CSS | Nombre visual | Código Hex | Uso exacto en la interfaz de SEM |
|---|---|---|---|
| `--bg-paper` | **Papel (Washi claro)** | `#F5F3ED` | Fondo general de toda la aplicación (emula textura de papel de arroz / lienzo washi). |
| `--bg-surface` | **Superficie** | `#FAF9F5` | Tarjetas de ejercicios, formularios de evaluación, fichas de cliente y paneles claros. |
| `--ink-primary` | **Tinta** | `#252520` | Texto principal, encabezados, trazos de pincel, ilustraciones anatómicas y fondos oscuros de contraste. |
| `--accent-terracotta` | **Terracota / Sello** | `#A52D23` | Acciones primarias, botón **"Llamar al entrenador"**, grupo muscular activo en animaciones y sellos de foco. |
| `--border-line` | **Línea** | `#DEDDD3` | Bordes sutiles de tarjetas, divisores finos y estructura de tablas. |
| `--status-olive` | **Oliva** | `#45624A` | Estados de éxito, ejercicios completados, planes aprobados por el entrenador y señales positivas. |
| `--text-secondary` | **Texto secundario** | `#69685E` | Metadatos, unidades (`kg`, `reps`, `min`), fechas y textos de apoyo. |

## 2. Sistema tipográfico contrastado

El contraste tipográfico refuerza la tensión entre solemnidad editorial y legibilidad funcional en sala de entrenamiento:

- **Titulares (`H1`, `H2`):** Tipografía **Serif elegante** con trazos marcados y carácter editorial (`Playfair Display`, `Georgia`, `'Times New Roman', serif`) o acentos puntuales de estilo pincel (*brush*), en peso regular y tamaño generoso.
- **Cuerpo de texto y controles:** Tipografía **Sans-Serif limpia y minimalista** (`Inter`, `Noto Sans`, `Arial, Helvetica, sans-serif`) para garantizar lectura instantánea en rutinas, series, tablas de clientes y botones.
- **Etiquetas y metadatos:** Sans-Serif en mayúsculas con espaciado entre letras moderado (`letter-spacing`) para categorías musculares, estados de cola y sellos de fase.

## 3. Estructura espacial (*Ma-ai*)

En las artes marciales japonesas, el *Ma-ai* es la distancia y el espacio consciente entre dos cuerpos. En la interfaz web de **SEM** se traduce en tres reglas de composición:

1. **Márgenes amplios y respirables:** El fondo `--bg-paper` no es un vacío que haya que rellenar; es el lienzo que da fuerza a los trazos en tinta `#252520`.
2. **Una idea principal por vista:** En la sección Hero una sola frase impactante (*"El que ama la disciplina ama el conocimiento"*) o una ilustración anatómica domina el ancho; en la sesión activa del cliente, el foco recae sobre el ejercicio en curso.
3. **Cero saturación de métricas:** Se descartan los gráficos decorativos ruidosos en favor de jerarquía tipográfica clara y sellos puntuales en terracota (`#A52D23`) u oliva (`#45624A`).

## Conectado con

- [Libro de marca, identidad y voz de SEM](libro-de-marca-y-voz.md)
- [Tinta digital, arte lineal y animaciones Corte de Espada](tinta-digital-y-microinteracciones.md)
- [Visor de animaciones anatómicas por grupo muscular](visor-animaciones-anatomicas.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 5.1 (Paleta de Colores), sección 5.2 (Tipografía con Carácter) y sección 5.3 (*Ma-ai*)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 34–38 y 75–102 (Minimalismo Expresivo, Wabi-Sabi digital, Claroscuro, tipografía contrastada y *Ma-ai*)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 31–35 y 53–57 (Design System, paleta washi y tipografía)

[Mapa de Marca y Arquitectura](README.md) · [Inicio](../README.md)
