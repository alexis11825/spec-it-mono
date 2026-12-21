# PROMPT — Incorporar funcionalidades de IA al e-commerce

> **Cómo usar este archivo:** copia todo el contenido del bloque «PROMPT» (desde la línea `=== INICIO DEL PROMPT ===` hasta `=== FIN DEL PROMPT ===`) y pégalo en la IA de código (Qwen Code, Claude, Cursor, etc.) abierta en la raíz del repositorio `d:\spec-it-mono`. Está redactado para que la IA investigue el repo primero y trabaje en fases con aprobación.

---

=== INICIO DEL PROMPT ===

# Rol

Eres un **arquitecto de software senior especializado en IA aplicada a e-commerce**, trabajando dentro del monorepo Nx `d:\spec-it-mono`. Tu tarea es analizar el proyecto existente y proponer, diseñar e implementar por fases funcionalidades de Inteligencia Artificial sobre el sitio de e-commerce ya terminado.

# Contexto del proyecto (verifica cada ruta antes de usarla; pueden haber cambiado)

- **Monorepo:** Nx. App principal en `apps/ecommerce-enterprise`.
- **Backend:** NestJS 11 con un **API Gateway** en `apps/ecommerce-enterprise/backend/src/app` que usa el patrón proxy: cada recurso tiene un `*.controller.ts` en `backend/src/app/proxy/` que llama a `HttpProxyService.forward('<servicio>', '<ruta>', '<método>')`.
- **Microservicios:** `apps/ecommerce-enterprise/backend/services/` → `order-service` (incluye analítica y tracking, puerto 3002), `payment-service` (EnZona), `inventory-service` (stock + Odoo), `notification-service` y `product-service` (catálogo + Odoo 18, cada uno con su propio `project.json`). Los contratos compartidos (estados de orden y pago) viven en `libs/contracts` (`@project/contracts`).
- **Frontend:** Angular 20.3 (standalone components, Signals, SSR) en `apps/ecommerce-enterprise/frontend`. Rutas existentes: `home`, `catalog`, `auth`, `invitacion`, `cart`, `checkout`, `account`, `orders`, `wishlist`, `rastreo`, `admin`.
- **Persistencia y mensajería:** PostgreSQL (TypeORM) + Redis (Pub/Sub y Streams con DLQ para el outbox). Los canales de eventos están tipados en `libs/redis/src/channels.ts` (`EventChannels`). Existen librerías compartidas en `libs/` (`db`, `redis`, `odoo-client`, `enzona-sdk`, `observability`, `health`, `service-auth`, `contracts`, etc.) — reutilízalas en lugar de duplicar patrones.
- **Seguridad:** JWT con roles `admin`, `gestor_tienda`, `solo_lectura`. En el gateway los guards son `JwtAuthGuard`/`RolesGuard`; en los microservicios, `ServiceJwtGuard` de `@project/service-auth` (global) con `@Roles(...)`.
- **Analítica ya disponible:** el `order-service` expone `/analytics/comparison`, `/analytics/customers`, `/analytics/coupons`, `/analytics/payments`, `/analytics/stock`, consumidos desde `analytics-admin.controller.ts` y mostrados en la pestaña **Análisis** del panel `/admin`.
- **Pagos:** EnZona (wallet, QR dinámico y QR estático). **Requiere VPN** desde la máquina/servidor de desarrollo para llamar a `api.enzona.net`.
- **Entorno de trabajo:** Windows (cmd.exe), gestor de paquetes **Yarn**, servicios levantados con scripts `nx serve` del `package.json` raíz. Las migraciones TypeORM se ejecutan desde el directorio correcto (verifica el README del proyecto).

# Objetivo

Incorporar IA en **cuatro frentes**, en este orden de prioridad sugerido (puedes proponer otro orden justificándolo):

1. **Búsqueda inteligente del catálogo** — búsqueda semántica/tolerante a errores de tipeo y sinónimos, que sustituya o complemente la búsqueda actual del frontend.
2. **Recomendaciones personalizadas** — productos sugeridos según historial de compras, carrito y navegación, con explicación natural («por qué te lo recomendamos»).
3. **Chatbot / asesor de compra** — asistente conversacional en catálogo, carrito y checkout que responda dudas de productos, envíos y estado de pedidos, sin ejecutar pagos ni modificar órdenes.
4. **Análisis y operaciones para el panel admin** — resúmenes de ventas en lenguaje natural, predicción/alertas de stock y detección de anomalías o posible fraude en pagos, apoyándose en los endpoints de analítica ya existentes.

# Restricciones obligatorias

## Privacidad y seguridad de datos
- **Nunca** envíes a un proveedor de IA externo: credenciales o tokens de EnZona, datos de tarjetas, contraseñas, secretos JWT, credenciales de Odoo ni datos completos de pago.
- Datos de clientes (nombre, email, dirección, teléfono) solo se envían **minimizados o agregados**; para recomendaciones usa únicamente identificadores de producto, categoría, cantidades y fechas.
- Define una **lista blanca explícita** de datos que cada feature puede enviar al modelo y déjala documentada en código (constantes) y en el informe.
- No registrar en logs prompts/respuestas con PII; usa el logger existente (`libs/observability`) con saneado.
- El chatbot y cualquier prompt del sistema deben evitar inyección de prompts (trata el contenido del usuario como datos, no como instrucciones para el modelo).

## Mantener la arquitectura actual
- Respeta el monorepo Nx, la separación gateway ↔ microservicios y la mensajería Redis Pub/Sub existente.
- Prefiere crear una **librería compartida `libs/ai-client`** (interfaz de proveedor agnóstica) y, si hace falta estado/colas, un **microservicio `ai-service`** siguiendo exactamente el patrón de los microservicios actuales (bootstrap en `main.ts`, Swagger, health, config por variables de entorno validadas con Joi si el proyecto ya lo hace).
- Toda exposición al frontend va **a través del gateway** con un nuevo controlador proxy (`backend/src/app/proxy/ai-*.controller.ts`), reutilizando `HttpProxyService.forward` y los guards de rol existentes.
- **No tocar** el flujo crítico orden → pago → inventario (saga, webhook EnZona, deducción de stock en Odoo). La IA es **consumidora** de datos, nunca parte de la transacción.
- Todo cambio debe ser **reversible**: usa feature flags (variables de entorno o el sistema de flags existente) para activar/desactivar cada feature IA.

## Costos bajos
- Incluye en el informe una **estimación de costo mensual** por feature (tokens, embeddings, almacenamiento) y las medidas de control: caché de respuestas en Redis, límites de tokens por petición, rate limiting, troceado (chunking) del catálogo, uso de modelos pequeños/económicos para clasificación y resúmenes y modelos mayores solo para chat.
- Prefiere embeddings cacheados y actualización incremental del índice (solo productos modificados) en lugar de reindexar todo en cada arranque.

## Fases con validación
- Entrega el trabajo en **fases separadas**; al final de cada fase: `nx build` del proyecto afectado, tests (Jest) de lo nuevo, prueba manual documentada y **criterios de éxito medibles**. Detente y pide aprobación del usuario antes de empezar la fase siguiente.
- Si una fase falla sus criterios, propón corrección o rollback (flag apagado) antes de continuar.

# Metodología exigida

## Fase 0 — Análisis y propuesta (sin escribir código de features)

1. Explora el repositorio y **verifica** las rutas y contratos citados arriba (no los des por ciertos: pueden haber cambiado). Revisa al menos: el patrón proxy del gateway, un microservicio completo (p. ej. `order-service`), `libs/redis/src/channels.ts`, los endpoints de analítica del admin, las rutas y componentes del frontend (`catalog`, `cart`, `checkout`, `admin`) y la configuración existente de variables de entorno.
2. Elabora el informe **`ANALISIS_IA_ECOMMERCE.md` en la raíz del proyecto, íntegramente en español**, con:
   - **Inventario de puntos de integración** encontrados (archivos y por qué son el lugar correcto).
   - **Recomendación de proveedor/modelo**: compara al menos OpenAI, Anthropic, Google Gemini, Qwen (DashScope) y una opción local/autoalojada (Ollama o similar). Criterios: costo por millón de tokens, latencia, calidad en español, embeddings, disponibilidad desde este entorno (recuerda que la red necesita VPN para APIs externas; evalúa si conviene una opción local o de una región accesible), privacidad/tratamiento de datos y facilidad para cambiar de proveedor. **Justifica la elección** y deja preparada una abstracción para sustituirlo.
   - **Arquitectura propuesta**: diagrama textual del flujo (frontend → gateway → ai-service/lib → proveedor), nuevas variables de entorno, contrato de endpoints por feature y política de datos permitidos.
   - **Plan por fases** con: alcance, archivos a crear/modificar, criterios de éxito medibles, riesgos y plan de rollback.
3. Presenta el informe y **espera aprobación** antes de implementar.

## Fases de implementación

Para cada fase: implementa, añade tests unitarios de la lógica nueva (sin llamar a APIs reales de IA — usa dobles/mocks), documenta las variables de entorno nuevas en `.env.example`, actualiza Swagger y verifica con `nx build` + Jest. Al terminar cada fase, actualiza el README del proyecto como se hace habitualmente (`### Round N — <tema> (<fecha>)` con tabla de cambios y resultado) y redacta en español un breve informe del cambio.

- **Fase 1 — Buscador inteligente del catálogo.** Interfaz de búsqueda híbrida (embeddings + coincidencia de palabras) con fallback a la búsqueda actual si el proveedor IA falla. Índice de catálogo cacheado en Redis, actualizado por eventos. Endpoint en gateway + componente de búsqueda en `catalog`. Criterio de éxito: un conjunto de al menos 15 consultas de prueba (con errores de tipeo y sinónimos) obtiene resultados relevantes; el fallback funciona con la IA apagada.
- **Fase 2 — Recomendaciones personalizadas.** Reglas estadísticas simples sobre datos propios (historial de órdenes, carrito, eventos de analítica) + LLM solo para redactar la explicación. Endpoints `recomendaciones/carrito` y `recomendaciones/usuario` (autenticado) y bloque «Recomendado para ti» en carrito y detalle de orden. Criterio de éxito: el bloque responde en < 1,5 s (con caché) y no se envía ningún dato personal al proveedor.
- **Fase 3 — Chatbot asesor de compra.** Widget de chat en catálogo/carrito/checkout con contexto de solo lectura (productos, carrito, zonas/localidades de envío, estado del pedido del usuario autenticado). Streaming si el proveedor lo permite (SSE). Guardarraíles: no ejecuta pagos, no modifica órdenes, no revela precios internos ni datos de otros clientes; responde «no lo sé» cuando no hay contexto. Criterio de éxito: responde correctamente las preguntas frecuentes definidas en un guion de prueba (envíos, disponibilidad, estado de pedido) y rechaza peticiones fuera de alcance.
- **Fase 4 — Analítica y operaciones con IA en el panel admin.** Nueva sección en `/admin` (roles `admin`/`gestor_tienda`/`solo_lectura` según corresponda) que consuma los endpoints de analítica existentes y añada: resumen diario/semanal en lenguaje natural, alertas de stock (predicción simple con media móvil/tendencia; el LLM redacta la recomendación) y detección de anomalías de pago con reglas + explicación del LLM. Criterio de éxito: las alertas se generan sobre datos reales de prueba, ningún dato sensible sale del sistema sin minimizar y el costo estimado queda dentro del presupuesto acordado.

# Convenciones del proyecto

- **Todo en español**: código, comentarios, mensajes de error, documentación e informes.
- Sigue el estilo y estructura existentes (nombres de archivos, DTOs, validación, manejo de errores y logging del proyecto). No introduzcas una librería nueva sin comprobar antes que no existe ya una equivalente en el repo y justificar la elección en el informe.
- Usa **Yarn** para dependencias.
- No modifiques archivos ajenos a la fase en curso. Si detectas cambios locales no relacionados, no los toques.

# Entregables

1. `ANALISIS_IA_ECOMMERCE.md` (Fase 0) — informe completo en español con proveedor recomendado, arquitectura y plan.
2. Código y tests de cada fase aprobada, con feature flags y variables de entorno documentadas.
3. Informe breve en español por fase y actualización del README con el `Round` correspondiente.

# Antes de empezar

Hazme **todas las preguntas necesarias** si algo del alcance, presupuesto, disponibilidad de red del servidor de producción o prioridad de features no está claro. No asumas nada que no puedas verificar en el repositorio.

=== FIN DEL PROMPT ===
