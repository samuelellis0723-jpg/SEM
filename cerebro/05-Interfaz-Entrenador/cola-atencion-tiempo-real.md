---
title: "Sistema de alarma y cola de atención en tiempo real"
area: entrenador
type: pattern
tags: ["cola-atencion", "alarma", "fifo", "tiempo-real", "entrenador"]
status: active
source: "raw/sem/Hellen dijo.md"
sources: ["raw/sem/Hellen dijo.md", "raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/samuel dijo .md"]
---

# Sistema de alarma y cola de atención en tiempo real

## En resumen

- Cuando uno o varios clientes presionan el botón **"Llamar al entrenador"**, el dashboard del entrenador recibe una alerta inmediata y muestra las solicitudes en una **lista de espera ordenada visualmente por orden de llegada**.
- Cada tarjeta de la cola muestra de forma personalizada **quién llama, su foto/perfil, el ejercicio o máquina exacta donde se encuentra y hace cuánto solicitó ayuda**.
- Aunque el entrenador ve claramente el orden de llegada, **puede marcar como "Hecho" a cualquiera de los clientes de la lista sin bloqueo estricto** (por ejemplo, si otro cliente de la cola está justo a su lado en esa misma zona), actualizando la lista automáticamente.

## Ciclo completo de la cola de atención

```
[Cliente A toca botón en Prensa] ──► Posición #1 en Cola (Orden de llegada visible)
[Cliente B toca botón en Polea]  ──► Posición #2 en Cola
[Cliente C toca botón en Banca]  ──► Posición #3 en Cola
                                            │
         1. Entrenador toca [ Voy yo / Tomar llamado ] en la tarjeta que va a atender
            (Bloquea la tarjeta para que otro entrenador en turno no camine al mismo
             sitio y avisa al celular del cliente: "El entrenador X va en camino")
                                            │
         2. Al terminar la asistencia presencial, presiona [ Marcar como Hecho ]
            (Puede atender y cerrar cualquier tarjeta de la lista según cercanía)
                                            │
                                            ▼
                         La tarjeta marcada se cierra y el resto
                         de la lista se actualiza automáticamente
```

## Anatomía de cada tarjeta en la cola de espera

1. **Orden de llegada visible (#1, #2, #3...):** Numeración clara determinada por la marca de tiempo en que cada usuario presionó el botón, que sirve de guía visual sin impedir que el entrenador atienda primero a alguien más cercano en sala.
2. **Identificación personalizada:** Nombre del cliente, fotografía/avatar y cualquier bandera de riesgo biomecánico relevante de su ficha (por ejemplo, *"Precaución: hombro derecho / manguito rotador"*).
3. **Ubicación / Máquina exacta:** Extraída automáticamente del ejercicio que el cliente tiene marcado como activo en su sesión (por ejemplo, *"Sentadilla Goblet / Zona de peso libre"*).
4. **Redirección inteligente por turno o durante una evaluación presencial, con botón `"Voy yo"`, opción `"Liberar"` y privacidad:**
   - Si el entrenador titular del cliente no está en turno —o si está en el **sub-estado automático `"En Evaluación Presencial"`** (mientras mide o evalúa a un cliente durante 20–30 minutos)—, **el sistema redirige automáticamente la solicitud a la cola de los entrenadores libres en sala**.
   - Cuando cualquiera de ellos toca **`"Voy yo / Tomar"`**, los demás entrenadores ven quién lo tomó (evitando caminatas duplicadas) y solo ven el ejercicio activo y la precaución técnica necesaria, **sin acceso a las fotografías de progreso ni a los datos privados que son exclusivos de su entrenador titular**.
   - Si en el camino otro socio detiene al entrenador que tomó el llamado, dispone del botón **`"Liberar / Pasar a otro entrenador"`** para devolverlo a la cola o enviárselo directamente en 1 toque a un compañero en línea a través del **chat superior entre entrenadores**.
5. **Acción de cierre (`"Hecho"`) + Micro-sello biomecánico opcional de 2 segundos:**
   - Al tocar **`"Marcar como Hecho"`**, la consulta queda cerrada al instante, y durante 2.5 segundos aparece una barra inferior discreta con **3 sellos opcionales de 1 toque**: **`[ ✓ Técnica dominada ]`**, **`[ ⚖️ Postura corregida ]`** o **`[ ⚠️ Sigue con molestia ]`**.
   - Si el entrenador sigue caminando, desaparece sola; si toca un sello, queda guardado en el historial del ejercicio para alimentar la sugerencia de **desbloqueo de ejercicios** al final del ciclo de 4–6 semanas.

## Conectado con

- [Botón Llamar al Entrenador con contexto automático](../04-Interfaz-Cliente/boton-llamar-entrenador.md)
- [Panel de clientes asignados y actividad en vivo](panel-clientes-en-vivo.md)
- [Ficha integral del cliente y aprobación de rutinas](ficha-integral-y-aprobacion.md)

## Fuentes del proyecto

- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · línea 15 (cola personalizada cuando varias personas tocan el botón a la vez, ordenada según fue marcada, y botón para marcar la consulta como "hecho" actualizando la lista de espera)
- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.1 y sección 3.1.3 (Sistema de alarma / cola de atención en vivo con nombre, ejercicio/máquina actual y prioridad por orden de solicitud)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · línea 18 (alarma para cuando el cliente toca el botón de llamar al entrenador)

[Mapa de la Interfaz del Entrenador](README.md) · [Inicio](../README.md)
