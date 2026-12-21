# 📖 Glosario de Términos — E-Commerce Enterprise

> Guía de referencia rápida para personas con conocimiento básico de desarrollo web.  
> Cada término incluye: **Palabra**, **Significado** y **Cómo usarlo** en este proyecto.

---

## A

### AdminGuard
**Significado:** Guardia de ruta que verifica si el usuario autenticado tiene el rol `admin`. Protege las rutas del panel de administración (`/admin`).
**Cómo usar:** En el frontend, se aplica en `admin.routes.ts` como `canActivate: [adminGuard]`. En el backend, `AdminGuard` verifica la firma JWT con `verifyAsync()` y comprueba que `rol === 'admin'`. Si no eres admin, recibes un error 403 (Forbidden).

### Angular (v20)
**Significado:** Framework de Google para construir interfaces de usuario (frontend). Es el que renderiza las páginas que ves en el navegador.
**Cómo usar:** El frontend está en `apps/ecommerce-enterprise/frontend/`. Se ejecuta con `yarn ecom:frontend:dev` y se accede en `http://localhost:4200`. Usa componentes standalone (sin NgModules), Signals para estado reactivo y detección de cambios zoneless.

### API Gateway
**Significado:** Punto de entrada único del backend. Todas las peticiones del frontend pasan por aquí y se redirigen al microservicio correspondiente. Es como un "recepcionista" que distribuye las solicitudes.
**Cómo usar:** Corre en el puerto 3000. El frontend llama a `/api/v1/products`, `/api/v1/orders`, etc., y el gateway reenvía cada petición al microservicio correcto (product-service, order-service, etc.).

### AsyncLocalStorage
**Significado:** API de Node.js que permite guardar datos (como el correlation ID) a lo largo de una cadena de llamadas asíncronas, sin pasar parámetros manualmente.
**Cómo usar:** El proyecto lo usa internamente en `@project/observability` para propagar el `correlationId` y el `traceId` a todos los logs y servicios sin acoplamiento.

---

## B

### Backup
**Significado:** Copia de seguridad de los datos (PostgreSQL, Redis, Odoo) para recuperarlos en caso de desastre.
**Cómo usar:** Automático cada 6h en Docker (`docker-compose.yml`, servicio `backup`). Manual con `./scripts/backup-local.sh`. Restaurar con `./scripts/backup-local.sh --restore <archivo>`. Retención por defecto: 7 días.

---

## C

### Cache / Caché
**Significado:** Almacenamiento temporal de datos frecuentes para evitar consultas repetidas a la base de datos. En este proyecto, Redis funciona como caché.
**Cómo usar:** product-service usa Redis caching con TTL de 2-5 minutos. Cuando se escribe un producto, la caché se invalida automáticamente para que la siguiente lectura traiga datos frescos.

### Circuit Breaker
**Significado:** Patrón que detecta cuando un servicio externo (como EnZona u Odoo) está fallando y "abre el circuito" para dejar de enviarle peticiones, devolviendo una respuesta de fallback en su lugar. Después de un tiempo, permite un "intento de prueba" para ver si el servicio se recuperó.
**Cómo usar:** Implementado con la librería `opossum`. Si EnZona falla más del 60% de las veces en 30s, el circuito se abre y retorna un error amigable. Tras 60s, permite un reintento. Configurable en `CircuitBreakerService`.

### CQRS (Command Query Responsibility Segregation)
**Significado:** Patrón que separa las operaciones de escritura (Commands) de las de lectura (Queries). Permite optimizar cada lado de forma independiente.
**Cómo usar:** En product-service y order-service, los handlers de comandos (ej: `CrearProductoCommand`) manejan escritura, y los de consultas (ej: `ListarProductosQuery`) manejan lectura. Se usa `@nestjs/cqrs` con `CommandBus` y `QueryBus`.

### Correlation ID
**Significado:** Identificador único (UUID v4) que se asigna a cada petición HTTP. Permite rastrear una solicitud a través de múltiples microservicios en los logs.
**Cómo usar:** Se genera automáticamente en `CorrelationIdMiddleware`. Se propaga en el header `X-Correlation-ID`. Todos los logs de `JsonLoggerService` lo incluyen para poder buscar un request completo en Kibana/Grafana.

### CORS (Cross-Origin Resource Sharing)
**Significado:** Mecanismo de seguridad del navegador que controla qué dominios pueden acceder a la API. Sin CORS, un sitio malicioso podría hacer peticiones a tu API.
**Cómo usar:** La variable `CORS_ORIGINS` define los orígenes permitidos (ej: `http://localhost:4200`). En producción es obligatoria; si no está configurada, la aplicación no arranca.

### CSRF (Cross-Site Request Forgery)
**Significado:** Ataque donde un sitio malicioso envía peticiones a tu API usando las cookies del usuario autenticado. La protección CSRF verifica que la petición realmente vino de tu frontend.
**Cómo usar:** El proyecto usa "doble submit cookie": `CsrfMiddleware` genera una cookie `csrf_token` y el frontend envía un header `x-csrf-token` con el mismo valor. Si no coinciden, la petición se rechaza.

### CSP (Content Security Policy)
**Significado:** Header HTTP que indica al navegador qué recursos (scripts, imágenes, estilos) están permitidos cargar. Previene ataques XSS al bloquear la ejecución de código no autorizado.
**Cómo usar:** Configurado en `SecurityHeadersMiddleware`. Usa nonce dinámico por request (sin `unsafe-inline`). `img-src` no permite `data:` para evitar SVG con JavaScript embebido.

### Cupones (Coupons)
**Significado:** Códigos de descuento que los usuarios pueden aplicar a sus compras (ej: `BIENVENIDO10` = 10% de descuento).
**Cómo usar:** En checkout, el usuario ingresa un código → se valida server-side con `GET /coupons/validate` → si es válido, se aplica el descuento. Cada cupón tiene límite de usos global y por usuario (`perUserLimit`, default: 1).

---

## D

### Dead Letter Queue (DLQ)
**Significado:** Cola donde se envían los mensajes que fallaron tras agotar los reintentos. Como un "buzón de mensajes perdidos" que alguien puede revisar manualmente.
**Cómo usar:** Cuando un mensaje falla más de 5 veces (ej: deducción de stock en Odoo), se guarda en la tabla `dlq_mensaje` con el error, el payload original y el estado. Se puede consultar y resolver manualmente.

### Docker Compose
**Significado:** Herramienta que define y ejecuta múltiples contenedores (servicios) con un solo archivo de configuración. Como un "orchestrador" que levanta toda la infraestructura junta.
**Cómo usar:** `docker-compose up -d` levanta PostgreSQL, Redis, Odoo, gateway, microservicios y frontend. `docker-compose down` los detiene. Los archivos son `docker-compose.yml` (dev), `.staging.yml` y `.prod.yml`.

### DTO (Data Transfer Object)
**Significado:** Objeto que define la estructura de los datos que se envían o reciben en las APIs. Valida que los datos tengan el formato correcto antes de procesarlos.
**Cómo usar:** En el backend, cada endpoint tiene su DTO (ej: `CrearProductoDto`, `LoginDto`). Se usan decoradores de `class-validator` como `@IsString()`, `@IsEmail()`, `@IsStrongPassword()`. El `ValidationPipe` con `forbidNonWhitelisted: true` rechaza campos extra.

---

## E

### E2E Tests (End-to-End)
**Significado:** Pruebas que verifican flujos completos de principio a fin, simulando lo que hace un usuario real (registrarse, comprar, pagar).
**Cómo usar:** Ubicados en `backend-e2e/src/ecommerce-backend/`. Se ejecutan con `yarn nx e2e ecommerce-backend-e2e`. Usan `supertest` contra la app NestJS real. Hay ~100 tests cubriendo checkout, catálogo, inventario, cupones, etc.

### EnZona
**Significado:** Pasarela de pagos cubana que permite recibir pagos a través de su aplicación móvil, usando códigos QR o redirección web.
**Cómo usar:** El payment-service se integra con la API de EnZona. En sandbox (desarrollo), se usa `ENZONA_MOCK=true` para simular pagos. En producción, `ENZONA_ENV=production`. El SDK está en `@project/enzona-sdk` con auto-retry y token single-flight.

### EnvValidatorService
**Significado:** Servicio que valida al arrancar que todas las variables de entorno obligatorias están configuradas. Si falta alguna, el servicio no arranca (fail-fast).
**Cómo usar:** Registrado como provider en los 6 servicios. Cada servicio define sus variables requeridas (ej: gateway requiere `JWT_SECRET`, payment-service requiere `ENZONA_API_KEY`). Está en `@project/env-validator`.

---

## F

### Fail-fast
**Significado:** Principio de diseño donde la aplicación falla inmediatamente al detectar un problema de configuración (ej: variable de entorno faltante), en vez de continuar con valores por defecto inseguros.
**Cómo usar:** Todas las credenciales y secrets usan `getOrThrow()`. Si `JWT_SECRET` no está definida, la app no arranca. No hay fallbacks inseguros para secretos.

---

## G

### Guards
**Significado:** Funciones que protegen las rutas, verificando si el usuario tiene permiso para acceder a una página o endpoint.
**Cómo usar:** `AuthGuard` (frontend) verifica que el usuario esté autenticado antes de mostrar una página protegida. `AdminGuard` verifica rol admin. `JwtAuthGuard` (backend) verifica el token JWT. `RolesGuard` verifica roles con `@Roles()`.

---

## H

### Health Checks
**Significado:** Endpoints que permiten saber si un servicio está funcionando correctamente. Se usan para monitoreo automático.
**Cómo usar:** `GET /health` = liveness (¿está vivo?), retorna status + timestamp. `GET /health/readiness` = readiness (¿está listo?), verifica conexiones a Redis, PostgreSQL y Odoo. Docker los usa para saber si un contenedor está saludable.

### HSTS (HTTP Strict Transport Security)
**Significado:** Header que obliga al navegador a usar siempre HTTPS, incluso si el usuario escribe `http://`. Previene ataques de downgrade.
**Cómo usar:** Configurado en `SecurityHeadersMiddleware` y `nginx.conf` con `max-age=63072000; includeSubDomains; preload`.

### httpOnly Cookies
**Significado:** Cookies que el navegador no permite que JavaScript lea (solo el servidor). Protege los tokens JWT contra robo por ataques XSS.
**Cómo usar:** El backend emite cookies `access_token` y `refresh_token` con `httpOnly: true, secure: true, sameSite: 'strict'`. El frontend usa `withCredentials: true` para enviarlas automáticamente. Nunca se accede a los tokens desde JavaScript.

---

## I

### Idempotencia
**Significado:** Propiedad que asegura que hacer la misma petición múltiples veces produce el mismo resultado. Crucial en pagos para evitar doble cobro.
**Cómo usar:** `IdempotencyInterceptor` en payment-service lee el header `X-Idempotency-Key`. Si la key ya existe en Redis → retorna la respuesta anterior sin ejecutar de nuevo. Si no → adquiere un lock atómico (`SET NX EX`), ejecuta y cachea la respuesta por 24h.

---

## J

### JWT (JSON Web Token)
**Significado:** Token criptográfico que contiene información del usuario (ID, rol) y está firmado con un secreto. El backend lo genera al hacer login y el frontend lo envía en cada petición para identificarse.
**Cómo usar:** Al hacer login, el backend emite cookies httpOnly con el access token (15 min) y refresh token (7 días). La estrategia JWT acepta tokens desde cookie o header `Authorization: Bearer`. Para rotar secrets sin invalidar sesiones: `JWT_SECRET_PREVIOUS`.

---

## K

### Kubernetes (K8s)
**Significado:** Plataforma que orquesta contenedores a escala: decide cuántas instancias correr, reinicia las que fallan y balancea el tráfico.
**Cómo usar:** Manifiestos en `k8s/`. `kubectl apply -f k8s/` para desplegar. Incluye namespace, configmap, deployments (2 réplicas por servicio), services, ingress, HPA (auto-scaling), PDB y NetworkPolicies.

---

## L

### Lazy Loading
**Significado:** Técnica donde las páginas (módulos) solo se cargan cuando el usuario navega a ellas, reduciendo el tiempo de carga inicial.
**Cómo usar:** En `app.routes.ts`, cada feature usa `loadChildren` para cargar su módulo solo cuando se accede a la ruta. Ej: `/catalog` solo carga el código del catálogo cuando el usuario visita esa página.

---

## M

### MFA (Multi-Factor Authentication)
**Significado:** Requiere dos formas de autenticación: algo que sabes (contraseña) y algo que tienes (código TOTP de una app como Google Authenticator).
**Cómo usar:** Los admins deben tener MFA activado obligatoriamente (PCI DSS Req. 8.3). Si un admin intenta login sin MFA, recibe 401. Setup vía `POST /auth/mfa/setup` → genera secreto TOTP → verificar con `POST /auth/mfa/verify` → activar con `POST /auth/mfa/enable`.

### Microservicios
**Significado:** Arquitectura donde la aplicación se divide en servicios pequeños e independientes, cada uno con su propia base de datos y responsabilidad específica.
**Cómo usar:** Este proyecto tiene 5 microservicios: product (puerto 3001), order (3002), payment (3003), inventory (3004) y notification (3005). Cada uno se ejecuta independientemente. Se comunican entre sí mediante Redis Streams (eventos asíncronos).

### Migraciones (TypeORM)
**Significado:** Scripts que modifican la estructura de la base de datos de forma controlada y versionada (crear tablas, agregar columnas, etc.).
**Cómo usar:** `yarn db:migrate` ejecuta las migraciones pendientes. Nunca se usa `synchronize: true`; todas las tablas se crean exclusivamente mediante migraciones. Las migraciones están en `backend/services/product-service/src/migrations/`.

---

## N

### NestJS
**Significado:** Framework de Node.js para construir aplicaciones backend robustas y escalables. Usa TypeScript, decoradores y una arquitectura modular.
**Cómo usar:** El API Gateway y los 5 microservicios están construidos con NestJS 11. Cada servicio tiene sus módulos, controladores y servicios. Se ejecuta con `yarn ecom:backend:dev` (gateway) o `yarn service:all` (todos los microservicios).

### Nx
**Significado:** Herramienta que gestiona un monorepo: permite tener múltiples proyectos (frontend, backend, librerías) en un solo repositorio, compartiendo configuración y dependencias.
**Cómo usar:** Los comandos Nx ejecutan tareas: `yarn nx serve ecommerce-backend`, `yarn nx test product-service`, `yarn nx build ecommerce-frontend`. La configuración está en `nx.json`.

---

## O

### Odoo
**Significado:** ERP (Enterprise Resource Planning) de código abierto que gestiona inventario, ventas, facturación y más. En este proyecto, almacena el catálogo de productos y el inventario real.
**Cómo usar:** Se comunica vía JSON-RPC (librería `@project/odoo-client`). product-service sincroniza productos cada 5 min. inventory-service hace deducciones de stock vía `stock.picking`. order-service sincroniza órdenes pagadas como `sale.order`.

### OnPush
**Significado:** Estrategia de detección de cambios en Angular que solo revisa un componente cuando sus inputs cambian o se dispara un evento, en vez de revisar constantemente.
**Cómo usar:** Todos los 29 componentes del frontend usan `ChangeDetectionStrategy.OnPush`. Es obligatorio en modo zoneless para que la UI se actualice correctamente.

### Outbox Pattern
**Significado:** Patrón que garantiza que los eventos se publican de forma confiable. Primero guarda el evento en la base de datos (tabla `outbox_mensaje`), luego un proceso de polling lo publica en Redis. Si la publicación falla, el mensaje permanece para reintentar.
**Cómo usar:** Usado por order-service, payment-service e inventory-service. Un polling cada 5s lee mensajes pendientes ordenados por fecha y los publica. Si falla 5 veces → DLQ. Auto-limpieza de mensajes publicados >1 hora.

### OWASP Top 10
**Significado:** Lista de los 10 riesgos de seguridad web más críticos (ej: inyección, XSS, control de acceso roto). Es el estándar de referencia para evaluar la seguridad de una aplicación web.
**Cómo usar:** El proyecto fue auditado contra OWASP Top 10 (2021). Todas las vulnerabilidades P0-P3 fueron corregidas (V-01 a V-20). SAST con Semgrep verifica automáticamente contra estas reglas en CI.

---

## P

### PCI DSS
**Significado:** Estándar de seguridad para cualquier empresa que procesa pagos con tarjeta. Define 12 requisitos (ej: proteger datos de tarjeta, mantener redes seguras, controlar acceso).
**Cómo usar:** El proyecto cumple con PCI DSS SAQ A (la plataforma nunca recibe datos de tarjeta — la pasarela EnZona los maneja). MFA obligatorio para admins, JWT verificado con firma, logs de auditoría, plan de respuesta a incidentes. Documentado en [`docs/operacion/PCI-DSS-COMPLIANCE.md`](../operacion/PCI-DSS-COMPLIANCE.md).

### PostgreSQL
**Significado:** Sistema de base de datos relacional donde se guardan los datos del e-commerce (usuarios, productos, órdenes, pagos, inventario, notificaciones).
**Cómo usar:** Cada microservicio tiene sus propias tablas en la misma base de datos `ecommerce`. Se conecta vía TypeORM con connection pooling. Las tablas se crean con migraciones (`yarn db:migrate`). Backup automático cada 6h.

### Prometheus
**Significado:** Sistema de monitoreo que recopila métricas (uso de memoria, latencia, errores) de los servicios y permite consultarlas y alertar sobre ellas.
**Cómo usar:** Todos los servicios exponen `GET /metrics` con métricas en formato Prometheus (contador de requests, histograma de duración, métricas de Node.js). Prometheus scrapea estos endpoints y Grafana visualiza los datos.

### Proxy HTTP
**Significado:** Mecanismo donde el gateway recibe una petición del frontend y la reenvía al microservicio correspondiente. El frontend nunca se comunica directamente con los microservicios.
**Cómo usar:** El gateway tiene controladores proxy (`product-proxy.controller.ts`, `order-proxy.controller.ts`, etc.) que usan `HttpProxyService` para reenviar peticiones. Ej: `GET /api/v1/products` → gateway → product-service:3001.

---

## Q

### QR Payment (Pago por QR)
**Significado:** Método de pago donde se genera un código QR que el usuario escanea con la app EnZona para pagar. El backend recibe la confirmación vía webhook.
**Cómo usar:** En checkout, el usuario selecciona "EnZona QR" → el backend llama a la QRAPI → se muestra el QR con countdown de 10 min → el usuario escanea y paga → webhook confirma → WebSocket notifica al frontend → redirige a success.

---

## R

### Race Condition
**Significado:** Error que ocurre cuando dos procesos acceden a los mismos datos al mismo tiempo y el resultado depende del orden de ejecución. En pagos, puede causar doble cobro o doble deducción de stock.
**Cómo usar:** El proyecto previene race conditions con: (1) UPDATE condicional en webhooks (`WHERE status NOT IN ('completed','failed')`), (2) lock atómico `SET NX EX` en idempotencia, (3) manejo de error PostgreSQL 23505 (unique violation) en creación de pagos.

### Rate Limiting
**Significado:** Límite en la cantidad de peticiones que un usuario puede hacer en un período de tiempo. Previene abuso y ataques de fuerza bruta.
**Cómo usar:** `AppThrottlerModule` limita a 3 req/s y 100 req/min globalmente. Endpoints de auth tienen límites más estrictos: login/register 5 req/min, refresh 10 req/min. `UserAwareThrottlerGuard` limita por userId (autenticados) o IP (anónimos).

### Redis
**Significado:** Base de datos en memoria ultra-rápida usada como caché y como sistema de mensajería entre microservicios (Streams).
**Cómo usar:** - **Caché**: product-service cachea productos con TTL 2-5 min. - **Streams**: los microservicios publican eventos (`order.created`, `payment.completed`) en Redis Streams y otros servicios los consumen con `XREADGROUP`. - **Locks**: `SET NX EX` para idempotencia y locks distribuidos.

### Redis Streams
**Significado:** Mecanismo de Redis que permite que los microservicios se comuniquen entre sí de forma asíncrona y confiable. Como un "canal de mensajes" donde un servicio publica y otro escucha.
**Cómo usar:** Los productores publican eventos con `XADD` (ej: `payment.completed`). Los consumidores leen con `XREADGROUP` (consumer groups). Si un consumidor falla, el mensaje permanece para otro consumidor.claimIdleMs = 3 min.

---

## S

### Saga Pattern
**Significado:** Patrón para gestionar transacciones distribuidas entre múltiples microservicios. Si un paso falla, ejecuta "acciones compensatorias" para deshacer los cambios anteriores.
**Cómo usar:** En order-service, `OrdenSaga` orquesta: `PagoCompletado` → orden paga, `PagoFallido` → orden cancelada, `InventarioReservado` (éxito) → orden confirmada, `InventarioReservado` (fallo) → orden cancelada + liberar stock.

### SIEM (Security Information and Event Management)
**Significado:** Sistema que recopila y analiza eventos de seguridad (login fallido, CSRF rechazado, rate limit excedido) para detectar ataques.
**Cómo usar:** `JsonLoggerService.security()` emite 11 tipos de eventos SIEM estructurados en los logs. Estos logs se pueden enviar a un sistema SIEM externo (ej: ELK, Splunk) para monitoreo centralizado.

### Signals
**Significado:** Sistema de gestión de estado reactivo de Angular. Cuando un signal cambia, la UI se actualiza automáticamente solo donde se usa ese signal.
**Cómo usar:** El frontend usa `signal()` para estado, `computed()` para valores derivados y `effect()` para efectos secundarios. Ej: `productos = signal<IProducto[]>([])` en ProductListComponent.

### SSR (Server-Side Rendering)
**Significado:** Técnica donde el servidor renderiza la página HTML antes de enviarla al navegador. Mejora el SEO y el tiempo de carga inicial.
**Cómo usar:** Configurado en `app.routes.server.ts`. Catálogo y auth se renderizan en el servidor (mejor SEO). Carrito y checkout se renderizan en el cliente (datos dinámicos). El archivo `server.ts` usa `http-proxy-middleware` v4 como reverse proxy.

### Swagger / OpenAPI
**Significado:** Herramienta que genera documentación interactiva de la API. Permite ver todos los endpoints, sus parámetros y probarlos directamente desde el navegador.
**Cómo usar:** Accesible en `http://localhost:3000/docs` en desarrollo. Incluye autenticación Bearer. **Deshabilitado en producción** salvo `SWAGGER_ENABLED=true`. Todos los microservicios lo tienen configurado.

---

## T

### Tailwind CSS
**Significado:** Framework de CSS que proporciona clases utilitarias (ej: `text-center`, `bg-blue-500`) para estilizar componentes sin escribir CSS personalizado.
**Cómo usar:** Versión 4 con `@use "tailwindcss"` en `styles.scss`. Las rutas de contenido están en `tailwind.config.js`. Todas las clases se usan directamente en los templates HTML de Angular.

### Transfermóvil
**Significado:** Pasarela de pagos cubana que permite pagos vía redirección web y confirmación por webhook. Alternativa a EnZona.
**Cómo usar:** En checkout, el usuario selecciona Transfermóvil → el backend redirige al usuario a la página de pago → el usuario paga → Transfermóvil envía webhook a `POST /payments/webhook/transfermovil` → se confirma el pago. En sandbox: `TRANSFERMOVIL_MOCK=true`.

### TypeORM
**Significado:** ORM (Object-Relational Mapper) para TypeScript/Node.js que permite interactuar con la base de datos usando clases y decoradores en vez de escribir SQL directamente.
**Cómo usar:** Cada entidad es una clase decorada con `@Entity()` (ej: `Product`, `Order`). Las columnas se definen con `@Column()`. Las relaciones con `@OneToMany()`, `@ManyToOne()`. Las consultas se hacen con `Repository<Entity>` y QueryBuilder. Connection pooling configurable.

---

## V

### Variables de Entorno
**Significado:** Valores de configuración que se leen desde el sistema operativo (archivos `.env`). Permiten configurar secretos, URLs y parámetros sin hardcodearlos en el código.
**Cómo usar:** Archivo `.env` (local, no en git) contiene los valores reales. `.env.example` (en git) tiene la referencia sin valores. Las variables obligatorias fallan al arrancar si faltan (fail-fast). Se leen con `ConfigService.getOrThrow()`.

---

## W

### Webhook
**Significado:** Notificación HTTP que un servicio externo (ej: EnZona) envía a tu servidor cuando ocurre un evento (ej: el usuario pagó). Como un "callback" que alguien te llama cuando algo pasa.
**Cómo usar:** EnZona envía webhooks a `POST /payments/webhook`. El payment-service verifica la firma HMAC, consulta el estado real en EnZona (doble verificación), actualiza la BD y publica el evento `payment.completed`. Los webhooks duplicados se detectan con UPDATE condicional.

### WebSocket
**Significado:** Protocolo que permite comunicación bidireccional en tiempo real entre el servidor y el navegador. A diferencia de HTTP, el servidor puede enviar mensajes al cliente sin que este lo pida.
**Cómo usar:** `PaymentsGateway` en payment-service emite `payment-status-{orderId}` cuando un pago se completa. El frontend del checkout escucha este evento para redirigir automáticamente a la página de éxito sin necesidad de polling.

---

## Z

### Zoneless
**Significado:** Modo de Angular donde la detección de cambios no depende de Zone.js, sino que se basa en Signals. Más rápido y con menor bundle size.
**Cómo usar:** Configurado con `provideZonelessChangeDetection()` en `app.config.ts`. El polyfill `zone.js` fue eliminado de `project.json`. Requiere que todos los componentes usen `OnPush` y Signals para la gestión de estado.

---

## 🔤 Términos de Infraestructura

| Término | Significado | Cómo usarlo |
|---------|-------------|-------------|
| **Monorepo** | Un solo repositorio git que contiene múltiples proyectos relacionados (frontend, backend, librerías). | `d:\spec-it-mono` contiene todo. Nx gestiona las dependencias entre proyectos. |
| **Contenedor (Docker)** | Paquete aislado que incluye una aplicación y todas sus dependencias, garantizando que funcione igual en cualquier entorno. | `docker-compose up -d` levanta todos los contenedores. Cada servicio tiene su Dockerfile. |
| **Ingress** | Punto de entrada en Kubernetes que dirige el tráfico externo a los servicios internos. Como el "portero" del cluster. | En `k8s/ingress.yaml`: `/api` → gateway, `/` → frontend. |
| **HPA (Horizontal Pod Autoscaler)** | Escala automáticamente el número de réplicas de un servicio según la carga (CPU, memoria). | En `k8s/scaling-policies.yaml`. Si el gateway supera 70% CPU, añade más réplicas (hasta 5). |
| **PDB (Pod Disruption Budget)** | Garantiza que siempre haya un mínimo de réplicas disponibles durante mantenimientos o fallos. | En `k8s/scaling-policies.yaml`. Mínimo 1 réplica disponible siempre. |
| **NetworkPolicy** | Reglas de firewall a nivel de pod que controlan qué servicios pueden comunicarse entre sí. | En `k8s/scaling-policies.yaml`. Solo el gateway puede hablar con los microservicios. |

---

## 🔤 Términos de Seguridad

| Término | Significado | Cómo usarlo |
|---------|-------------|-------------|
| **XSS (Cross-Site Scripting)** | Ataque donde se inyecta código JavaScript malicioso en una página web. El proyecto lo previene con CSP, sanitización y cookies httpOnly. | `SafeHtmlPipe` sanitiza HTML dinámico. `SafeUrlPipe` valida URLs. CSP bloquea scripts no autorizados. |
| **HMAC** | Código de autenticación que verifica que un mensaje (ej: webhook) no ha sido modificado y viene de quien dice ser. | EnZona firma sus webhooks con HMAC. `validarFirma()` en el SDK verifica la firma antes de procesar el webhook. |
| **TOTP (Time-based One-Time Password)** | Código de 6 dígitos que cambia cada 30 segundos, generado por una app autenticadora (ej: Google Authenticator). Se usa para MFA. | Los admins configuran MFA → escanean el código QR con su app → al hacer login, ingresan el código TOTP junto con su contraseña. |
| **SAST (Static Application Security Testing)** | Herramienta que analiza el código fuente en busca de vulnerabilidades sin ejecutarlo. Como un "revisor de ortografía" para seguridad. | Semgrep corre en CI contra reglas OWASP Top 10. Resultados subidos a GitHub Security tab como SARIF. |
| **DAST (Dynamic Application Security Testing)** | Herramienta que ataca la aplicación real en ejecución para encontrar vulnerabilidades. Como un "pentest automatizado". | OWASP ZAP Baseline Scan corre contra staging después del deploy en CI. |
| **Trivy** | Escáner de vulnerabilidades en imágenes Docker. Verifica que las dependencias del sistema operativo y librerías no tengan fallos de seguridad conocidos. | Corre en CI después de construir las imágenes Docker. Falla si hay vulnerabilidades CRITICAL. |

---

> **Última actualización**: 22 de septiembre de 2026
