---
title: "Consulta y mantenimiento del cerebro de SEM"
area: vision
type: guide
tags: ["agentes", "documentacion", "sem", "gobernanza"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/samuel dijo .md"]
---

# Consulta y mantenimiento del cerebro de SEM

Empieza en [el mapa maestro de SEM](README.md). Usa el mapa de cada área para localizar una característica, flujo de usuario, regla biomecánica o especificación visual del sitio. Cuando quieras rastrear de qué entrevista o nota surgió una función, consulta el [índice de fuentes](indice-de-fuentes.md) o el [catálogo plano](Index.md).

## Identidad y propiedad del proyecto

- **Marca única:** El nombre oficial y exclusivo de la plataforma es **SEM** (el nombre anterior *Olimpyc Fit* que aparece en documentos históricos de `raw/sem/` quedó descartado y no debe usarse en notas nuevas ni en la interfaz).
- **Founder:** **Samuel** es el único Founder y propietario del proyecto **SEM**.
- **Propósito de esta bóveda:** Este cerebro almacena **exclusivamente el conocimiento funcional, biomecánico, de experiencia de usuario, de marca y de estructura de módulos del sitio web SEM**, listo para que humanos y agentes de IA lo consulten al diseñar planes de implementación o desarrollar nuevas funcionalidades en repositorios de código.

## Consultar y citar

1. Lee el título, el área (`area`) y las etiquetas (`tags`). Distingue concepto (`concept`), guía (`guide`), patrón/flujo (`pattern`) y mapa (`moc`) mediante la propiedad `type`.
2. Localiza al final de cada nota el apartado **Fuentes del proyecto**. La propiedad `source` indica la ruta de la fuente principal desde la raíz (`raw/sem/...`), y `sources` reúne todas las fuentes que respaldan la nota.
3. Si al planificar una funcionalidad detectas una duda de producto no cubierta en la nota derivada, consulta el pasaje correspondiente en `raw/sem/` y pregunta a **Samuel** antes de inventar reglas de negocio.

## Editar y mantener la bóveda

- Trata `raw/sem/` como archivo histórico de **solo lectura**. Conserva sus nombres, espacios y bytes exactos.
- Trabaja siempre en la nota derivada correspondiente dentro de las siete carpetas numeradas (`01-` a `07-`). Usa español claro, nombres descriptivos en `kebab-case.md` y enlaces Markdown relativos estándar (`[texto](ruta.md)`).
- Conserva las seis propiedades obligatorias en el bloque YAML inicial (`title`, `area`, `type`, `tags`, `status: active`, `source` y opcionalmente `sources`).
- Los valores válidos de `area` son: `vision`, `biomecanica`, `asistente-ia`, `cliente`, `entrenador`, `empresa` y `diseno-arquitectura`.
- Los valores válidos de `type` son: `concept`, `guide`, `pattern` y `moc`.
- Al crear, renombrar o retirar una nota, actualiza [Index.md](Index.md), el `README.md` de su carpeta, [indice-de-fuentes.md](indice-de-fuentes.md) y los enlaces cruzados, y ejecuta `python3 scripts/validar.py` para comprobar que haya cero fallos.
