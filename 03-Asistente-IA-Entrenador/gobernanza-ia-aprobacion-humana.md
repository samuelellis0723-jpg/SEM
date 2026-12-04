---
title: "Gobernanza de IA y autoridad final del entrenador"
area: asistente-ia
type: concept
tags: ["gobernanza", "aprobacion", "entrenador", "seguridad-clinica"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/con respecto a las entrevistas se dijo.md"]
---

# Gobernanza de IA y autoridad final del entrenador

## En resumen

- En **SEM**, la inteligencia artificial es un **copiloto biomecánico**, nunca un sustituto autónomo del criterio profesional del entrenador.
- El sistema distingue visual y operativamente entre una **Propuesta de IA** (estado borrador/sugerencia) y un **Plan Aprobado por el Entrenador** (único plan ejecutable por el cliente).
- El cliente tiene **bloqueada la edición libre** de sus ejercicios, cargas base y resultados de tests físicos para garantizar la integridad de su prevención de lesiones.

## Estados y permisos sobre la rutina

| Rol en SEM | Permisos sobre evaluaciones y rutinas | Restricciones de seguridad |
|---|---|---|
| **Agente de IA** | Analiza el perfil biomecánico (tras un prefiltro determinista de seguridad en código), sugiere rutinas iniciales, redacta el porqué de cada ejercicio (citando solo campos realmente medidos) y propone reestructuraciones ante ausencias. | **No puede publicar ni activar** una rutina nueva directamente sin aprobación del entrenador (salvo aplicar el **Modo Rampa de Retorno Pre-Autorizado** por el entrenador el primer día que un cliente regresa tras una inasistencia). |
| **Entrenador** | Ejecuta/valida tests, revisa propuestas de la IA, edita manualmente ejercicios/series/cargas, aprueba planes y autoriza desbloqueos o reestructuraciones. | Es el responsable final de confirmar que el plan se ajusta al contexto real y humano del atleta. |
| **Cliente** | Consulta su plan aprobado, altera únicamente **el orden de ejecución del día** (si una máquina está ocupada), marca series/ejercicios y reporta ausencias o llamadas de ayuda. | **No puede modificar libremente** los ejercicios asignados, las cargas base ni los datos de su evaluación biomecánica. |

## Beneficios de este modelo de gobernanza

1. **Seguridad física del cliente:** Evita que un usuario sin criterio biomecánico altere cargas o sustituya un ejercicio correctivo por uno lesivo para sus palancas.
2. **Ahorro de tiempo para el entrenador:** El entrenador no empieza desde una hoja de Excel en blanco; recibe el 90 % del análisis y estructuración listos por parte del agente IA y dedica su tiempo al ajuste fino y al acompañamiento humano en sala.
3. **Confianza institucional del gimnasio:** La empresa garantiza un estándar de calidad homogéneo en todas sus prescripciones sin perder el toque personal de su equipo de entrenadores.

## Conectado con

- [Generación de rutinas personalizadas con el Agente IA](generacion-rutinas-personalizadas.md)
- [Reestructuración de rutinas por inasistencia o imprevistos](reestructuracion-por-inasistencia.md)
- [Sesión activa, calentamiento y control de ejecución](../04-Interfaz-Cliente/sesion-activa-y-ejecucion.md)
- [Ficha integral del cliente y aprobación de rutinas](../05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 1 (entrenador humano como autoridad final), sección 2.B.4 (Gobernanza de datos y criterio profesional) y sección 3.1.2 (distinción entre Propuesta de IA y Plan Aprobado)
- [con respecto a las entrevistas se dijo](../raw/sem/con%20respecto%20a%20las%20entrevistas%20se%20dijo.md) · línea 1 (reestructuración siempre con confirmación del entrenador)

[Mapa del Asistente de IA](README.md) · [Inicio](../README.md)
