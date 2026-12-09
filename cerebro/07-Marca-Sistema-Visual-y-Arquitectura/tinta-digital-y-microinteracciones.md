---
title: "Tinta digital, arte lineal y animaciones Corte de Espada"
area: diseno-arquitectura
type: pattern
tags: ["tinta-digital", "animaciones", "corte-de-espada", "svg", "microinteracciones"]
status: active
source: "raw/sem/samuel dijo .md"
sources: ["raw/sem/samuel dijo .md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/alex dijo.md"]
---

# Tinta digital, arte lineal y animaciones Corte de Espada

## En resumen

- **SEM** sustituye las cajas genéricas y los degradados suaves por **recursos gráficos de tinta digital** (trazos de pincel seco en SVG, manchas sutiles e ilustraciones anatómicas en arte lineal de alto contraste).
- El movimiento en la interfaz sigue el concepto de **"Corte de Espada"**: preloaders que revelan elementos como un trazo de tinta fresca sobre papel washi y transiciones de *hover/click* rápidas, directas y afiladas.
- Todas las animaciones respetan la preferencia de accesibilidad `prefers-reduced-motion` para no entorpecer la operación diaria en el gimnasio.

## 1. Elementos gráficos: La Tinta Digital

| Recurso gráfico | Especificación visual | Aplicación en SEM |
|---|---|---|
| **Trazos de pincel seco (*Dry Brush*)** | Vectores SVG o PNG transparentes en color tinta (`#252520`) con bordes orgánicos e imperfectos. | Divisores de sección, subrayados de titulares principales y marcos de acento que rompen la rigidez de las líneas rectas. |
| **Sellos de acento (*Hanko / Stamp*)** | Bloques compactos en rojo Terracota (`#A52D23`) con texto claro o trazos caligráficos. | Indicadores de estado activo, insignias de ejercicio desbloqueado y botón de llamada al entrenador. |
| **Ilustraciones en alto contraste (*Threshold / Line Art*)** | Arte lineal detallado en blanco, papel washi y tinta negra (`#252520`), **sin degradados suaves ni estilos 3D plásticos**. | Figuras anatómicas, íconos de patrones de movimiento y gráficos editoriales de bienvenida. |

## 2. Motor de microinteracciones ("Corte de Espada")

Inspirado en la cinética visual de *Vagabond*, el movimiento en **SEM** nunca es lento, gomoso ni rebotante; es **rápido, limpio y decisivo**:

1. **Preloader y entrada de vistas (Trazo de tinta en lienzo):** Al cargar la plataforma o revelar una sección principal, el texto o la ilustración anatómica aparece mediante una máscara o trazo SVG (`stroke-dashoffset`) que simula estar dibujándose con tinta negra en ese instante sobre el papel `#F5F3ED`.
2. **Hovers y acciones afiladas (Barrido horizontal):** Al pasar el cursor o tocar un botón de acción, la transición utiliza un llenado instantáneo o una máscara de barrido horizontal rápido en tinta (`#252520`) o terracota (`#A52D23`), evocando un corte limpio.
3. **Temporizador visual sutil de descanso:** Entre series durante la sesión activa, el tiempo de descanso sugerido por la IA/entrenador se acompaña de un indicador visual discreto y limpio (por ejemplo, una línea fina de tinta `#252520` o acento oliva `#45624A` que progresa sin alarmas estridentes ni cronómetros invasivos).
4. **Accesibilidad (`prefers-reduced-motion`):** Si el dispositivo del usuario o del entrenador tiene activada la reducción de movimiento, las revelaciones de tinta y barridos se simplifican a cambios de estado instantáneos sin pérdida de contraste.

## Conectado con

- [Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai](estetica-wabi-sabi-paleta-tipografia.md)
- [Visor de animaciones anatómicas por grupo muscular](visor-animaciones-anatomicas.md)
- [Mapa de módulos técnicos y funcionales del sitio](mapa-modulos-del-sitio.md)

## Fuentes del proyecto

- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 39–41, 61–64 y 89–99 (Elementos gráficos de tinta digital, filtros de umbral/arte lineal y animaciones "Corte de Espada")
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 5.3 (Tinta Digital, Animaciones "Corte de Espada" y soporte `prefers-reduced-motion`)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 36–38 y 58–61 (Recursos SVG/PNG y animaciones de carga)

[Mapa de Marca y Arquitectura](README.md) · [Inicio](../README.md)
