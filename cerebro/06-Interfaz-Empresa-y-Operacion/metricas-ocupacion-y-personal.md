---
title: "Métricas de ocupación, personal y fechas de registro"
area: empresa
type: concept
tags: ["empresa", "metricas", "ocupacion", "personal", "eventos-gym"]
status: active
source: "raw/sem/documento_maestro_del_proyecto_SEM.md"
sources: ["raw/sem/documento_maestro_del_proyecto_SEM.md", "raw/sem/Hellen dijo.md"]
---

# Métricas de ocupación, personal y fechas de registro

## En resumen

- La interfaz empresarial de **SEM** ofrece al dueño o administrador del gimnasio el control operativo sobre **clientes, entrenadores, fechas de registro, asistencia, estado de máquinas y comentarios**.
- **El entrenador como tal no es evaluado ni calificado con puntuaciones de rendimiento** dentro de la plataforma; el enfoque del sistema es darle herramientas para acompañar mejor a sus clientes, mientras la empresa supervisa el aforo y el estado de la sucursal.
- También gestiona la publicación de **eventos y promociones del gimnasio** que se muestran en la interfaz de los clientes.

## Módulos del panel empresarial (Soporte Multi-Sucursal para Cadenas)

| Módulo en la Interfaz Empresa | Qué controla la administración (por sede o global de la cadena) | Valor para el negocio del gimnasio |
|---|---|---|
| **0. Jerarquía Multi-Sede Adaptativa (Oculta si es 1 sola sede, Activa en Cadenas)** | Si el gimnasio tiene **1 sola sede**, toda la interfaz multi-sucursal se oculta automáticamente para mantener la simplicidad *Ma-ai*. Si registra **2 o más sedes**, activa el selector **`[Consolidado Cadena | Sede A | Sede B]`** y la asignación de un **Encargado por Sucursal**. | Simplicidad total para un gimnasio local y escalabilidad corporativa para cadenas como *Smart Fit* o *Gold's Gym*. |
| **1. Importador inteligente por Cédula (Excel/CSV), Pagos Manuales y Reasignación de Carteras** | • **Upsert por Cédula con vista previa:** Actualiza fechas de pago sin duplicar cuentas ni borrar historial biomecánico, y reparte clientes nuevos equitativamente entre entrenadores.<br>• **Registro 100 % manual de pagos** (SINPE Móvil, transferencia, efectivo o tarjeta, **sin IA**) operado directamente por recepción/administración.<br>• **Reasignación de cartera en 2 clics** (permanente por baja/cambio de sede o temporal por vacaciones/incapacidad) para nunca dejar clientes huérfanos. | Incorporación y actualización diaria de miles de miembros sin errores y continuidad garantizada ante rotación de personal. |
| **2. Mapa de Saturación de Sala (Clientes vs. Entrenadores en Turno) y Retención** | • **Gráfica de Aforo (QR/Huella) vs. Entrenadores en Turno y Llamados en Cola:** Muestra al dueño en qué horas pico falta personal en piso sin calificar punitivamente al entrenador.<br>• **Contador de Retención:** Miembros reactivados en el mes tras ausencias largas. | Demuestra financieramente cómo **SEM** retiene membresías y optimiza horarios de entrenadores. |
| **3. Estado de máquinas y buzón por sede** | Bandeja centralizada de avisos de mantenimiento por equipos en mal estado (enrutados a la sucursal donde el cliente escaneó su QR), comentarios de clientes y reportes anónimos. | Mantenimiento preventivo ágil y control directo de la experiencia en cada sucursal. |
| **4. Gestor de eventos y promociones** | Publicación de avisos, retos internos, horarios especiales y promociones comerciales globales de la cadena o exclusivos de una sede. | Comunicación directa en la pantalla diaria del cliente sin depender de redes sociales externas. |

## Conectado con

- [Modelo híbrido: Gimnasios B2B y Entrenadores Independientes](../01-Vision-y-Estrategia/modelo-hibrido-b2b-independiente.md)
- [Progreso, metas mensuales, eventos y buzón del cliente](../04-Interfaz-Cliente/progreso-metas-y-comunidad.md)
- [Control de acceso y presencia en vivo mediante QR](control-acceso-qr.md)
- [Buzón directo a la empresa y reporte de máquinas dañadas](buzon-reportes-y-maquinas.md)

## Fuentes del proyecto

- [documento\_maestro\_del\_proyecto\_SEM](../raw/sem/documento_maestro_del_proyecto_SEM.md) · sección 2.B.6 (Tercera interfaz empresarial: métricas de asistencia, ocupación, rendimiento de entrenadores y estado de máquinas) y sección 3.1.4 (Eventos y promociones del gym)
- [Hellen dijo](../raw/sem/Hellen%20dijo.md) · líneas 17–18 (Empresa: personal y clientes, fechas de registro y control, control de comentarios)

[Mapa de Administración y Operación](README.md) · [Inicio](../README.md)
