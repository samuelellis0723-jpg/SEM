# Documento Maestro del Proyecto — Olimpyc Fit


Este documento consolida la totalidad del proyecto **SEM**: la visión del producto, el problema biomecánico a resolver, las funciones y herramientas del sistema, el motor de inteligencia artificial especializado en antropometría y tests físicos, el libro de marca oficial, la dirección estética (*Minimalismo Expresivo / Wabi-Sabi digital*) y los hallazgos clave obtenidos en las mentorías y validaciones del hackathon. Está diseñado como fuente  para crear el **plan de implementación y desarrollo**.

---

## 1. Visión General y Pitch del Proyecto

### El Problema Real
En la mayoría de los gimnasios casi nunca se realizan tests físicos ni evaluaciones previas a las personas porque suelen tomar mucho tiempo o los entrenadores no cuentan con una herramienta ágil para ejecutarlos e interpretarlos. Como resultado, se asignan **rutinas generales** iguales para todos, ignorando que cada cuerpo tiene características distintas en **flexibilidad, estabilidad, fuerza base, condiciones de salud y antropometría** (por ejemplo, tren inferior más largo que el superior, brazos largos o cuello corto con mayor propensión a lesiones en deportes de contacto). Cuando una persona ejecuta un ejercicio que exige mayor movilidad, estabilidad o fuerza de la que posee en ese momento, ocurren las lesiones.

### La Solución (*De 0 a 1*)
**SEM** es una plataforma web de acompañamiento al entrenamiento diseñada para prevenir lesiones y mejorar la condición física real de cada persona, superando el enfoque genérico y de simple registro de aplicaciones .

Con un **asistente de IA con enfoque de entrenador**, Olimpyc Fit cruza **tests físicos ágiles, mediciones antropométricas, historial/condiciones médicas y objetivos** para generar rutinas personalizadas, justificar el porqué biomecánico de cada ejercicio y dar seguimiento continuo, manteniendo siempre al entrenador humano como autoridad final.

### Pitch Resumido (30–45 segundos)
> **SEM**es una plataforma de entrenamiento diseñada para prevenir lesiones y mejorar el rendimiento real de cada persona, superando el enfoque genérico de apps como Hevy.
> 
> Muchos gimnasios omiten los tests físicos por falta de tiempo o criterio y aplican rutinas iguales para todos, ignorando diferencias en flexibilidad, estabilidad, fuerza base y antropometría —como brazos o piernas más largas o un cuello corto con mayor vulnerabilidad en deportes de contacto—, lo que dispara el riesgo de lesiones.
> 
> Con un asistente de IA con enfoque de entrenador, **SEM** cruza tests físicos, mediciones antropométricas, perfil y objetivos para crear rutinas a medida, explicar por qué se asigna cada ejercicio y dar seguimiento continuo. Cuenta con interfaz para **entrenadores** (perfiles, rutina del día, progreso en vivo y alerta inmediata con ubicación exacta cuando un cliente presiona el botón para llamar al entrenador) e interfaz para **clientes** (rutina guiada, exploración por grupo muscular, animaciones anatómicas en bucle y botón de llamada al entrenador), todo bajo una identidad editorial cálida y una estética visual de alto contraste tipo *washi* y trazos de tinta.

---

## 2. Hallazgos e Insights Clave  (Grabaciones 1 y 2)

### A. Estrategia de Negocio y Pitch (Mentoría *0 a 1*)
1. **Diferenciación radical :** No posicionarse como "otro tracker de gimnasio"o como "otras rutinas simples" sino como una solución biomecánica preventiva hecha a medida para los clientes que desafía el consenso de las rutinas estándar en gimnasios y apps y tambien una app que ayude con la transcripcion de los ejercicios  procurando unir al entrenador y al cliente.
2. **Marco de construcción (Problema → Insight Contrario → Solución):**
   - **Problema:** Entrenadores que realizan las transcripciones de ejercicios,evaluaciones y planeamientos en excel o cuaderno, clientes que abandonan sus planes por  lesiones, rutinas genéricas sin evaluación previa.
   - **Insight contrario:** El rendimiento y la seguridad no dependen de levantar más peso siguiendo una plantilla estándar, sino de adaptar la selección de ejercicios a las palancas anatómicas (antropometría) y rangos de movilidad reales de cada individuo, usando la IA como copiloto del entrenador.
   - **Solución:** Plataforma dual (Entrenador + Cliente) impulsada por IA biomecánica.


### B. Flujos Críticos de Producto Validados con Usuarios
1. **Contexto automático en el botón "llamar al entrenador":**
   - El cliente inicia su sesión de entrenamiento y marca el ejercicio que va a realizar en ese momento (pudiendo alterar el orden de la rutina si una máquina está ocupada).
   - Al presionar **"Llamar al entrenador"**, el sistema envía una alerta en tiempo real al entrenador que incluye: **Nombre del cliente + Ejercicio/máquina actual + Orden de llegada (cola de atención)**. Así el entrenador sabe exactamente quién lo necesita y hacia dónde caminar.
2. **Transparencia pedagógica ("El porqué de cada ejercicio"):**
   - Cada ejercicio en la rutina del cliente debe mostrar no solo la animación de ejecución, sino la **razón biomecánica** por la cual fue seleccionado para su perfil.
3. **Sistema de progresión y desbloqueo de ejercicios:**
   - Si un cliente presenta rigidez o baja estabilidad (ej. rodillas rígidas o falta de movilidad en manguito rotador), la IA asigna ejercicios preparatorios/correctivos. Al completarlos y superar la reevaluación periódica (mensual/trimestral), se **desbloquean** ejercicios más exigentes.
4. **Gobernanza de datos y criterio profesional:**
   - El cliente **no** puede alterar libremente su rutina, cargas base ni datos de evaluación; cualquier ajuste pasa por revisión y aprobación del entrenador.
5. **Centralización de mediciones e historial:**
   - Reemplazar los PDFs perdidos en WhatsApp/correo centralizando tests físicos, antropometría, reportes *InBody* y comparativas temporales en el perfil del cliente.
6. **Para la llegada de los clientes Y entrenadores al centro:**
   - **Tercera interfaz empresarial (Administración/Dueño):** Métricas de asistencia, ocupación, rendimiento de entrenadores y estado de máquinas.
   - **Acceso por QR:** Esto esta pensado para que en un gymnacios cuando los clientes y entrenadores llegan pongan el QR Unico de ellos y de esa forma en la interfaz empresarial se guarda el flujo de los clientes que llegaron y se esa forma le sale al entrenador los clientes que estan actualmente en el gym y cuales no han ingresado a las instalaciones aun.
este QR Unico puede dar muchas mas funcionalidades como si un cliente no ah pagado aun entre otros
   - **Canal de reporte anónimo:** Reporte de máquinas dañadas o situaciones de acoso/conducta directamente a la administración del gimnasio.

---

## 3. Arquitectura Funcional y Herramientas del Sistema

### 3.1. Funciones del Sistema

#### 1. Diagnóstico, Tests Físicos y Antropometría (Prevención de Lesiones)
- Registro ágil de **tests físicos** (flexibilidad/movilidad articular, estabilidad, fuerza base).
- Registro de **mediciones antropométricas** (proporciones tren superior/inferior, longitud de brazos/fémur, longitud/fortaleza de cuello, composición corporal / InBody).
- Registro de **historial médico y condiciones** (lesiones previas, asma, rinitis, restricciones).
- Identificación automática de limitaciones o desequilibrios para adaptar o descartar ejercicios riesgosos.

#### 2. Asistente de IA Especializado (Agente Entrenador)
- Evaluación integral del estado físico, antropometría, tests, condiciones médicas y objetivos del cliente.
- Generación de **rutinas personalizadas** basadas en evidencia científica y criterios biomecánicos con ayuda del entrenador y siguiendo sus indicaciones.
- Explicación detallada del **porqué** de cada ejercicio y alertas de calentamiento específico (ej. movilidad de manguito rotador antes de press banca).
- Seguimiento continuo del progreso, desbloqueo de ejercicios y propuesta de ajustes periódicos.
- Distinción clara entre **Propuesta de IA** y **Plan Aprobado por el Entrenador**.

#### 3. Interfaz para Entrenadores
- **Vista general de clientes asignados** y estado de actividad ("Quién entrena hoy" en tiempo real).
- **Sistema de alarma / cola de atención en vivo:** Notificación inmediata cuando un cliente presiona el botón de ayuda, mostrando nombre, ejercicio/máquina actual y prioridad por orden de solicitud.
- **Consulta de perfil integral del cliente:** Datos personales, resultados de tests, antropometría, banderas de riesgo/limitaciones, historial InBody y objetivos, Tambien unas anotaciones que pueda hacer del cliente(ej. A este cliente le gusta hablar mucho).
- **Gestión y aprobación de rutinas:** Visualización de lo que le toca entrenar hoy a cada cliente, edición manual y aprobación de los planes generados por la IA.

#### 4. Interfaz para Clientes
- **Consulta de rutina diaria/semanal** con flujo guiado de sesión (permitiendo seleccionar/marcar el ejercicio activo en tiempo real).
- **Eventos del gym** Aca podran ver las promociones del gymy eventos que el gym 
- **Botón "Llamar al entrenador"** accesible en todo momento durante el entrenamiento.
- **Exploración por grupo muscular** que desea entrenar o revisar.
- **Guía visual superior :** Instrucciones claras, series/repeticiones/descansos, justificación biomecánica ("¿Por qué este ejercicio?") y seguimiento de evolución/desbloqueos.

#### 5. Animaciones Anatómicas por Grupo Muscular
- Visualizaciones animadas del cuerpo humano asociadas a cada grupo muscular trabajado, mostrando qué zona se activa y cómo se ejecuta el movimiento correctamente.

---

### 3.2. Herramientas / Módulos Técnicos a Construir

| Módulo | Responsabilidad Técnica |
| --- | --- |
| **1. Módulo de Evaluación, Tests y Antropometría** | Formularios estructurados para capturar tests funcionales, proporciones corporales, condiciones médicas y reportes InBody, generando el perfil biomecánico del cliente. |
| **2. Motor / Agente de IA (Asistente Biomecánico)** | Servicio de IA con prompts especializados y salida estructurada (JSON) que analiza el perfil biomecánico, consulta criterios científicos, genera la rutina, justifica cada ejercicio y sugiere progresiones. |
| **3. Dashboard de Entrenador (Tiempo Real)** | Panel con listado de clientes, vista "Entrenamiento de hoy", gestor de aprobación de rutinas, ficha biomecánica y receptor de alertas en vivo con cola de prioridad. |
| **4. App / Vista de Cliente** | Interfaz móvil/web de sesión activa, marcador de ejercicio en curso, checklist de series, explorador muscular, visor de progreso y botón de llamada al entrenador. |
| **5. Visor de Animaciones Anatómicas** | Componente interactivo/animado (SVG/Canvas/Lottie/Video en bucle) del cuerpo humano segmentado por grupo muscular y movimiento. |
| **6. Design System & Motor de Microinteracciones** | Sistema de componentes que fusiona la paleta y tipografía del Libro de Marca de Olimpyc Fit con los elementos gráficos de tinta digital y animaciones rápidas. |

---

## 4. Libro de Marca de SEM (Identidad y Voz)

### 4.1. Fundamento de Marca
- **Propósito:** Hacer más claro el proceso de planificar, practicar y revisar el entrenamiento individual.
- **Promesa:** Cada persona puede entender qué está haciendo, seguir su proceso y conversar los ajustes con su entrenador.
- **Posicionamiento:** SEM es una plataforma de acompañamiento al entrenamiento que reúne planificación, registro y seguimiento en un espacio personal para el entrenador y el cliente.
- **Principios:**
  - **Personalización:** el progreso parte de la situación y el ritmo de cada persona.
  - **Claridad:** los planes, las unidades y los siguientes pasos se presentan de forma comprensible.
  - **Acompañamiento:** el entrenador conserva un papel activo en las decisiones del plan.
  - **Cuidado:** el lenguaje reconoce límites, capacidades y diferencias individuales.
  - **Constancia:** se valora el proceso sostenido, sin convertir cada dato en una competencia.
- **Lemas oficiales:**
  - Diario / Plataforma: **"Tu proceso, con propósito."**
  - Portada / Campañas: **"Cada cuerpo, su propio camino."**

### 4.2. Personalidad, Voz y Microcopy
La marca es **cercana, serena, competente y alentadora**. Habla de movimiento y progreso sin juzgar cuerpos, imponer ritmos ni exagerar resultados.

- **Cómo escribir:**
  - Hablar directamente a la persona: *"Revisa tu plan"*, *"Registra tu sesión"*.
  - Explicar términos de entrenamiento y el porqué de cada ejercicio.
  - Reconocer el proceso: *"La constancia también es progreso."*
  - Presentar recomendaciones de la IA como propuestas revisadas con el entrenador: *"Conversa este ajuste con tu entrenador."*
- **Evitar:**
  - Promesas de transformación física garantizada o lenguaje de culpa (*"sin excusas"*).
  - Presentar mediciones como diagnósticos clínicos médicos.
  - Tratar el peso o la apariencia como medida de valor personal.

### 4.3. Mensajes de Referencia en la Interfaz

| Contexto | Texto Oficial |
| --- | --- |
| Inicio / Hero | “El que ama la disciplina ama el conocimiento.” |
| Cabecera de plataforma | “Tu proceso, con propósito.” |
| Constancia / Progreso | “La constancia también es progreso.” |
| Registro de sesión | “Registra tu sesión para revisar cómo va tu plan.” |
| Ajuste de plan | “Conversa este ajuste con tu entrenador.” |


### 4.4. Logotipo
- **Grafía:** **SEM** (en mayusculas en la marca gráfica para mantener cercanía).

- **Reglas:** Horizontal a color en navegación/cabeceras (mín. `145px` ancho); símbolo aislado en avatar/favicon (mín. `20px`); área de protección igual al diámetro del símbolo; sin sombras, degradados ni deformaciones.

---

## 5. Sistema Visual: Fusión Libro de Marca + Estética Neo-Asiática (*Wabi-Sabi Digital / Vagabond*)

El diseño integra la calidez editorial del Libro de Marca de **SEM** con la estructura de alto contraste, espacio negativo y trazos orgánicos del minimalismo Neo-Asiático:

### 5.1. Paleta de Colores (Claroscuro Editorial)

| Token | Nombre | Código Hex | Uso en la Interfaz |
| --- | --- | --- | --- |
| `--bg-paper` | **Papel (Washi claro)** | `#F5F3ED` | Fondo general de la aplicación |
| `--bg-surface` | **Superficie** | `#FAF9F5` | Tarjetas, formularios y paneles claros |
| `--ink-primary` | **Tinta** | `#252520` | Texto principal, encabezados, trazos y fondos oscuros |
| `--accent-terracotta` | **Terracota / Sello** | `#A52D23` | Acciones principales, botón de llamada, grupo muscular activo y acentos medidos |
| `--border-line` | **Línea** | `#DEDDD3` | Bordes sutiles, divisores y estructura |
| `--status-olive` | **Oliva** | `#45624A` | Éxito, ejercicios completados y señales positivas |
| `--text-secondary` | **Texto secundario** | `#69685E` | Metadatos, unidades, fechas y textos de apoyo |

### 5.2. Tipografía con Carácter
- **Titulares (H1, H2):** Tipografía Serif elegante con trazos marcados y estilo editorial (`Georgia, 'Times New Roman', serif` o `Playfair Display` si se cargan fuentes web), peso regular y tamaño generoso.
- **Cuerpo y Controles:** Tipografía Sans-Serif limpia y minimalista (`Arial, Helvetica, sans-serif` o `Inter / Noto Sans`) para lectura cómoda en tablas, rutinas y botones.
- **Etiquetas / Metadatos:** Sans-Serif en mayúsculas con espaciado moderado (`letter-spacing`).

### 5.3. Elementos Gráficos, Dinamismo y Estructura (*Ma-ai*)
- **Tinta Digital:** Divisores de sección y acentos visuales con trazos orgánicos de pincel seco o manchas de tinta en SVG (`#252520`), evitando líneas rígidas excesivas. Ilustraciones anatómicas en arte lineal de alto contraste (blanco/negro/tinta) sin degradados suaves.
- **Animaciones "Corte de Espada":**
  - *Preloader / Entrada:* Revelación rápida tipo trazo de tinta negra sobre lienzo.
  - *Microinteracciones (Hover / Click):* Transiciones afiladas y directas (llenado instantáneo o barrido horizontal en tinta `#252520` / terracota `#A52D23`). Respetar `prefers-reduced-motion` para accesibilidad.
- **Espacio en Blanco (*Ma-ai*):** Márgenes amplios y respirables. Priorizar **una idea principal por vista**, sin saturar la pantalla con métricas innecesarias.

---
