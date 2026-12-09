---
title: "Mapa de módulos técnicos y funcionales del sitio"
area: diseno-arquitectura
type: concept
tags: ["arquitectura", "modulos", "sitio-web", "flujo-sistema", "sem"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/alex dijo.md", "raw/sem/samuel dijo .md", "raw/sem/Hellen dijo.md"]
---

# Mapa de módulos técnicos y funcionales del sitio

## En resumen

- **SEM** se construye como **Sitio Web Responsive + App Móvil Instalable (PWA / *Progressive Web App*) desde una sola base de código**, con **selector de idioma Español / Inglés (`ES / EN`) desde el día 1 en todas las interfaces** (incluyendo el catálogo de ejercicios y las explicaciones del Agente de IA).
- El sistema está estructurado en **siete módulos funcionales interconectados** que sirven a las tres interfaces de usuario (**Cliente**, **Entrenador** y **Empresa / Independiente**).
- Este mapa sirve como puente directo entre la documentación funcional del cerebro y el plan de desarrollo e implementación en producción con agentes.

## Estrategia de Plataforma: Sitio Web + App Instalable (PWA) en un solo código

| Rol en SEM | Dispositivo principal | Cómo aprovecha la arquitectura Web + PWA de SEM |
|---|---|---|
| **Empresa / Cadenas Multi-Sede y Recepción** | Computadora de escritorio, laptop o tablet en recepción. | Opera como **Sitio Web de escritorio** amplio para importar listas Excel/CSV de miles de clientes, gestionar sucursales, revisar avisos de mantenimiento y escanear el QR de entrada. |
| **Entrenador (Planificación + Sala en Vivo)** | Computadora/tablet al planificar y **teléfono móvil** en el piso del gimnasio. | En escritorio revisa fichas, *InBody* y co-crea con la IA; en su móvil lleva la **PWA instalada** con **notificaciones `Web Push`** (sonido/vibración con pantalla bloqueada cuando un cliente toca *"Llamar al entrenador"*) y acceso a la **cámara** para escanear el QR de sus clientes. |
| **Cliente del Gimnasio o Entrenador** | **Teléfono móvil (iOS / Android)** con una mano durante el entrenamiento. | Entra en 2 segundos vía enlace o QR sin fricción de tiendas y con 1 toque **instala el icono de SEM en su pantalla de inicio** a pantalla completa, con pre-carga offline de sus animaciones del día y persistencia local ante cortes de señal en el gimnasio. |
| **Escalabilidad futura a tiendas (App Store / Google Play)** | Empaquetado híbrido opcional (*Capacitor*). | Permite envolver la misma base de código web/PWA para publicarla en tiendas en fases posteriores sin reprogramar la plataforma ni pagar comisiones del 15 %–30 % en el lanzamiento. |

## Diagrama de arquitectura funcional del sitio SEM

```
                   ┌──────────────────────────────────────────────────────────┐
                   │   7. DESIGN SYSTEM WABI-SABI & MOTOR DE MICROINTERACCIÓN │
                   │   (Paleta Washi/Tinta/Terracota, Corte de Espada, SVG)   │
                   └────────────────────────────┬─────────────────────────────┘
                                                │
       ┌────────────────────────────────────────┼────────────────────────────────────────┐
       ▼                                        ▼                                        ▼
┌──────────────────────────────┐ ┌──────────────────────────────┐ ┌──────────────────────────────┐
│  4. INTERFAZ DE CLIENTE      │ │  3. DASHBOARD DE ENTRENADOR  │ │  6. INTERFAZ EMPRESA / ADMIN │
│ • Onboarding + Estado Día 0  │ │ • Clientes en sala hoy (QR)  │ │ • Multi-Sede + Encargados    │
│ • Sesión activa + Calentam.  │ │ • Cola flexible en vivo      │ │ • Carga Excel/CSV + QR Único │
│ • Variante + Timer sutil     │ │ • Ficha, plantillas y notas  │ │ • Aviso máquinas a mantenim. │
│ • Botón Llamar Entrenador    │ │ • Chat IA + Aprobación/Agenda│ │ • Extensión Pagos Entrenador │
└──────────────┬───────────────┘ └──────────────┬───────────────┘ └──────────────┬───────────────┘
               │                                │                                │
               ▼                                ▼                                │
┌──────────────────────────────┐ ┌──────────────────────────────┐                │
│ 5. VISOR ANATÓMICO ANIMADO   │ │ 1. MÓDULO DE EVALUACIÓN,     │◄───────────────┘
│ • Filtro tipográfico limpio  │ │    TESTS Y ANTROPOMETRÍA     │
│ • Animaciones en bucle       │ │ • Palancas (campos opcion.)  │
│ • Foco activo en Terracota   │ │ • 5 patrones + InBody con IA │
└──────────────────────────────┘ └──────────────┬───────────────┘
                                                │
                                                ▼
                                 ┌──────────────────────────────┐
                                 │ 2. MOTOR / AGENTE DE IA      │
                                 │ • Prescripción + Variantes   │
                                 │ • "¿Por qué este ejercicio?" │
                                 │ • Desbloqueo interno         │
                                 │ • Tool Reestructuración (QR) │
                                 └──────────────────────────────┘
```

## Catálogo de los módulos del sitio

| Módulo del sitio | Responsabilidad funcional y estructura | Notas de referencia en la bóveda |
|---|---|---|
| **1. Módulo de Evaluación, Tests y Antropometría** | Captura estructurada de tests físicos (movilidad, estabilidad, 5 patrones submáximos), proporciones antropométricas (palancas), historial médico, reportes *InBody* y fotos en ayunas para construir el perfil biomecánico. | [Antropometría](../02-Biomecanica-y-Evaluacion/antropometria-y-palancas.md) · [Tests físicos](../02-Biomecanica-y-Evaluacion/bateria-tests-fisicos.md) · [Composición corporal](../02-Biomecanica-y-Evaluacion/composicion-corporal-y-salud.md) |
| **2. Motor / Agente de IA (Asistente Biomecánico)** | Servicio de IA con enfoque de entrenador y salida estructurada que genera rutinas a medida, redacta el porqué biomecánico, gestiona el desbloqueo progresivo y ejecuta la tool de reestructuración ante ausencias, siempre bajo aprobación del entrenador. | [Generación IA](../03-Asistente-IA-Entrenador/generacion-rutinas-personalizadas.md) · [El porqué](../03-Asistente-IA-Entrenador/transparencia-pedagogica-por-que.md) · [Reestructuración](../03-Asistente-IA-Entrenador/reestructuracion-por-inasistencia.md) · [Gobernanza](../03-Asistente-IA-Entrenador/gobernanza-ia-aprobacion-humana.md) |
| **3. Dashboard de Entrenador (Tiempo Real)** | Panel con listado de clientes, presencia en vivo por QR, cola FIFO de llamadas con botón "Marcar como hecho", ficha biomecánica con notas privadas, aprobador de planes de IA y alertas de fin de ciclo (4–6 semanas). | [Panel en vivo](../05-Interfaz-Entrenador/panel-clientes-en-vivo.md) · [Cola FIFO](../05-Interfaz-Entrenador/cola-atencion-tiempo-real.md) · [Ficha y aprobación](../05-Interfaz-Entrenador/ficha-integral-y-aprobacion.md) · [Alertas de ciclo](../05-Interfaz-Entrenador/alertas-ciclo-y-renovacion.md) |
| **4. App / Interfaz de Cliente** | Onboarding personalizado, vista de sesión activa con calentamiento del día, selector de ejercicio en curso, alerta de ejercicio sin marcar, botón "Llamar al entrenador", comparativa antes/después, eventos del gym y reporte de ausencia. | [Onboarding](../04-Interfaz-Cliente/onboarding-y-bienvenida.md) · [Sesión activa](../04-Interfaz-Cliente/sesion-activa-y-ejecucion.md) · [Llamar entrenador](../04-Interfaz-Cliente/boton-llamar-entrenador.md) · [Progreso y metas](../04-Interfaz-Cliente/progreso-metas-y-comunidad.md) |
| **5. Visor de Animaciones Anatómicas** | Componente ligero de animaciones en bucle por ejercicio y grupo muscular (con filtros tipográficos limpios para no sobrecargar el estilo *Ma-ai* con mapas interactivos pesados), resaltando en Terracota (`#A52D23`) la zona activada sobre arte lineal en tinta (`#252520`). | [Visor de animaciones anatómicas](visor-animaciones-anatomicas.md) |
| **6. Panel de Empresa, Super-Admin de SEM y Operación** | • **Consola Super-Admin de SEM (Nosotros):** Registro y aprobación de gimnasios/cadenas, panel de sedes/clientes activos y **Motor IA de Libro de Marca** (que adapta colores, logo, fuentes y bienvenida de cada gimnasio cliente con sello *"Powered by SEM"*, manteniendo a **SEM** como gimnasio real insignia con su estilo *Wabi-Sabi*).<br>• **Panel de Empresa:** Acceso por QR y huella digital en Modo Recepción (PIN), buzón de máquinas con 3 estados, importador CSV por cédula, reasignación de entrenadores y extensión para entrenadores independientes. | [Super-Admin y Marca IA](../06-Interfaz-Empresa-y-Operacion/consola-super-admin-sem-y-marca-ia.md) · [Acceso QR/Huella](../06-Interfaz-Empresa-y-Operacion/control-acceso-qr.md) · [Buzón y máquinas](../06-Interfaz-Empresa-y-Operacion/buzon-reportes-y-maquinas.md) · [Métricas](../06-Interfaz-Empresa-y-Operacion/metricas-ocupacion-y-personal.md) · [Extensión independiente](../06-Interfaz-Empresa-y-Operacion/extension-entrenador-independiente.md) |
| **7. Design System & Motor de Microinteracciones** | Sistema de componentes que aplica el Libro de Marca de **SEM**, la paleta Claroscuro Washi/Tinta/Terracota, los trazos SVG de pincel seco y las animaciones "Corte de Espada". | [Libro de marca](libro-de-marca-y-voz.md) · [Paleta y tipografía](estetica-wabi-sabi-paleta-tipografia.md) · [Tinta y animaciones](tinta-digital-y-microinteracciones.md) |

## Conectado con

- [Modelo híbrido: Gimnasios B2B y Entrenadores Independientes](../01-Vision-y-Estrategia/modelo-hibrido-b2b-independiente.md)
- [Periodización por fases y desbloqueo de ejercicios](../02-Biomecanica-y-Evaluacion/periodizacion-y-desbloqueo.md)
- [Estética Wabi-Sabi digital: paleta Claroscuro, tipografía y Ma-ai](estetica-wabi-sabi-paleta-tipografia.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 3.2 (Herramientas / Módulos Técnicos a Construir) y sección 2.B.6 (Tercera interfaz empresarial y QR)
- [alex dijo](../raw/sem/alex%20dijo.md) · líneas 40–61 (Herramientas que tendrá el sistema)
- [samuel dijo ](../raw/sem/samuel%20dijo%20.md) · líneas 43–65 (Módulos de evaluación, agente IA, dashboard, vista cliente, visor anatómico y Design System)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 1–18 (Estructura por roles: Registro, Usuario, Entrenador y Empresa)

[Mapa de Marca y Arquitectura](README.md) · [Inicio](../README.md)
