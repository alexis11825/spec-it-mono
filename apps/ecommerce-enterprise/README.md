# E-Commerce Enterprise Platform

> Monorepo Nx con plataforma de comercio electrónico headless que integra **Angular 20** (frontend), **NestJS 11** (API Gateway + microservicios), **Odoo 18** (ERP) y **EnZona / Transfermóvil** (pasarelas de pagos cubanas).

📖 **[Glosario de Términos](../../docs/arquitectura/GLOSSARY.md)** — Referencia rápida de 50+ términos técnicos con significado y uso práctico.

📚 **[Índice de documentación](../../docs/README.md)** — arquitectura, operación (runbooks, DLQ, conciliación, backup), decisiones (ADR) e informes.

---

## 🏗️ Arquitectura

```mermaid
flowchart TD
    UI[Frontend Angular 20] -->|REST /api| GW[API Gateway :3000]
    GW --> PS[product-service :3001]
    GW --> OS[order-service :3002]
    GW --> PayS[payment-service :3003]
    GW --> InvS[inventory-service :3004]
    GW --> Notif[notification-service :3005]

    OS -->|order.created| RedisPub[Redis Streams]
    InvS -->|order.created| RedisPub
    PayS -->|payment.completed| RedisPub
    GW -->|user.registered| RedisPub
    RedisPub --> OS
    RedisPub --> InvS
    RedisPub --> Notif

    PS --> Odoo[Odoo 18]
    PayS --> EnZona[EnZona SDK]
    InvS --> Odoo
    OS --> Odoo
    PS --> PG[(PostgreSQL)]
    OS --> PG
    PayS --> PG
    InvS --> PG
    Notif --> PG
```

```
┌──────────────┐     ┌──────────────────────────┐     ┌─────────────────┐
│  Angular 20  │────▶│   API Gateway :3000      │────▶│  product-service│ :3001
│  (Frontend)  │     │   (NestJS 11)            │────▶│  order-service  │ :3002
│  :4200       │     │                          │────▶│  payment-service│ :3003
└──────────────┘     │   Auth (JWT)             │────▶│  inventory-svc  │ :3004
                     │   Proxy HTTP /api/v1/*   │────▶│  notification   │ :3005
                     │   Products → :3001       │     └─────────────────┘
                     │   Orders   → :3002       │
                     │   Payments → :3003       │
                     └──────────┬───────────────┘
                                │                    ┌─────────────────┐
                     ┌──────────▼───────────┐        │    Redis 7      │
                     │     PostgreSQL 15    │◄───────│  (Streams +     │
                     └──────────────────────┘        │   cache)        │
                                                     └────────┬────────┘
                                                              │
                                                     ┌────────▼────────┐
                                                     │    Odoo 18      │
                                                     │  (JSON-RPC)     │
                                                     └─────────────────┘
```

### Stack Tecnológico

| Capa | Tecnología | Versión |
|------|-----------|---------|
| Frontend | Angular (Standalone, Zoneless, Signals) | 20 |
| Backend | NestJS (API Gateway + Microservicios) | 11 |
| ERP | Odoo (Headless, JSON-RPC) | 18 |
| Base de Datos | PostgreSQL | 15 |
| Cache / Mensajería | Redis (Streams + XREADGROUP) | 7 |
| Pagos | EnZona (SDK wrapper) + Transfermóvil | sandbox |
| Monorepo | Nx | 22 |
| Estilos | Tailwind CSS | 4 |

---

## 📁 Estructura del Proyecto

```
apps/ecommerce-enterprise/
├── frontend/                              # Angular 20
│   ├── src/app/
│   │   ├── core/
│   │   │   ├── interfaces/index.ts         # IProducto, ICartItem, IUsuario, IOrden…
│   │   │   ├── guards/                     # authGuard, adminGuard (4 roles del panel: admin, gestor_tienda, editor_contenido, solo_lectura) (+ spec)
│   │   │   ├── interceptors/               # auth, error (refresh deduplicado), loading (+ spec)
│   │   │   ├── i18n/                       # TranslationService + TranslatePipe (i18n, `| trans`) (+ spec)
│   │   │   ├── mocks/                      # Datos mock para desarrollo
│   │   │   └── services/                   # Única capa de servicios: odoo-http, auth, exchange-rate, seo, review, user-profile, loading, toastr, product, cart, order, payment, payment-websocket, user, analytics, shipping, tracking
│   │   ├── features/
│   │   │   ├── auth/                       # Login, Register, VerifyEmail, ForgotPassword, ResetPassword, Invitacion (aceptar invitación al panel)
│   │   │   ├── catalog/                    # ProductList (filtros, búsqueda, ordenamiento, etiquetas, categorías dinámicas), ProductDetail (reseñas, calificación, zoom táctil)
│   │   │   ├── cart/                       # Cart (cupones, multi-moneda, costo envío)
│   │   │   ├── checkout/                   # Checkout wizard 3 pasos, CheckoutQrService, checkout.validators.ts, checkout-callback.ts, Success, Cancel
│   │   │   ├── account/                    # Account, Profile, Settings
│   │   │   ├── orders/                     # OrderList, OrderDetail
│   │   │   ├── admin/                      # AdminDashboard, AdminOverview, admin.routes.ts (protegidas con adminGuard)
│   │   │   └── wishlist/                   # Lista de deseos
│   │   ├── shared/
│   │   │   ├── components/                 # Badge, LoadingSpinner, Toastr, Navbar, Footer, BackButton, NotFound, PasswordToggle, ProductCard
│   │   │   ├── pipes/                      # CupCurrencyPipe, SafeUrlPipe
│   │   │   └── utils/                      # order-status.util, reorder.util
│   │   ├── app.routes.ts                   # Lazy loading por feature
│   │   ├── app.routes.server.ts            # SSR render mode por ruta
│   │   └── app.config.ts                   # Zoneless + Router + HttpClient
│   ├── environments/                        # environment.ts / environment.prod.ts
│   ├── proxy.conf.json                     # /api → http://localhost:3000
│   ├── server.ts                           # SSR Express con http-proxy-middleware v4 (reverse-proxy robusto: error handling, cookies, timeouts)
│   └── styles.scss                          # @use "tailwindcss" (v4)
│
├── backend/
│   ├── src/                                # API Gateway (puerto 3000)
│   │   └── app/
│   │       ├── auth/                       # AuthController + AuthService (login, registro, invitaciones al panel) + TokenBlacklistService + cookie.util (httpOnly cookies) + verificación email
│   │       │   ├── permission.entity.ts    # PermissionEntity (permissions, UNIQUE module+action) + RoleEntity (roles ↔ role_permissions N:M)
│   │       │   ├── roles.guard.ts          # RolesGuard RBAC: bypass admin → roles → permisos granulares (falla cerrada, caché 60s)
│   │       │   ├── permission.decorator.ts # @Permission(module, action)
│   │       │   ├── roles.decorator.ts      # @Roles(...nombres de rol)
│   │       │   └── dto/                    # LoginDto, RegistrarDto, RefreshTokenDto, LogoutDto
│   │       ├── roles/                      # RolesController (CRUD /admin/roles) + RolesService (roles del sistema, permisos, caché)
│   │       ├── users/                      # UsersController + UsersService (emailVerificado, activationToken + expiración 24h)
│   │       │   └── dto/                    # ActualizarUsuarioDto, InvitarUsuarioDto
│   │       ├── proxy/                      # Proxy HTTP a microservicios
│   │       │   ├── http-proxy.service.ts   # Servicio genérico de reenvío (axios)
│   │       │   ├── product-proxy.controller.ts  # /api/v1/products → :3001
│   │       │   ├── order-proxy.controller.ts    # /api/v1/orders → :3002
│   │       │   ├── coupon-proxy.controller.ts   # /api/v1/coupons → :3002
│   │       │   ├── payment-proxy.controller.ts  # /api/v1/payments → :3003
│   │       │   ├── exchange-rate-proxy.controller.ts # /api/v1/exchange-rates → :3001
│   │       │   ├── review-proxy.controller.ts   # /api/v1/reviews → :3001
│   │       │   ├── admin-audit-proxy.controller.ts  # /api/v1/admin/audit → :3001
│   │       │   ├── admin-users-proxy.controller.ts  # /api/v1/admin/users → :3000
│   │       │   ├── stats-proxy.controller.ts    # /api/v1/stats/* → :3002
│   │       │   └── inventory-proxy.controller.ts   # /api/v1/inventory → :3004
│   │       ├── audit/                      # AuditService + AuditInterceptor global + EventoAuditoriaEntity
│   │       ├── outbox/                     # OutboxMensajeEntity
│   │       ├── config/                     # ConfigController (/api/v1/configuracion, admin) + ConfigService + ConfiguracionTienda
│   │       ├── seed/                       # SeedService (usuario admin + productos demo)
│   │       ├── shared/                     # TypeOrmExceptionFilter, validation utils
│   │       ├── common/
│   │       │   ├── http-client.ts          # Wrapper de axios
│   │       │   ├── health.controller.ts   # /health + /readiness (via @project/health)
│   │       │   ├── app-throttler.module.ts # Rate limiting por userId/IP (3 req/s, 100 req/min)
│   │       │   ├── user-aware-throttler.guard.ts # ThrottlerGuard que limita por userId autenticado
│   │       │   ├── json-logger.service.ts  # Logs JSON estructurados + eventos de seguridad SIEM
│   │       │   ├── app-config.service.ts   # Typed env vars
│   │       │   └── security-headers.middleware.ts  # CSP (sin data: en img-src), HSTS, X-Frame-Options
│   │       ├── app.controller.ts
│   │       ├── app.service.ts
│   │       └── app.module.ts               # Importa Auth + Users + Proxy + Guards
│   │
│   └── services/
│       ├── product-service/                # product-service (puerto 3001) — proyecto Nx propio
│       │   ├── src/app/                    # product, exchange-rate y review (controllers/services/entities), handlers CQRS, odoo-sync y seed; usa @project/service-auth para @Roles
│       │   ├── src/migrations/             # TypeORM migrations (odoo_id, unique, currency, etiqueta)
│       │   └── src/data-source.ts
│       │
│       ├── order-service/                  # order-service (puerto 3002)
│       │   └── app/
│       │       ├── commands/ handlers/     # CrearOrden, ActualizarEstado
│       │       ├── queries/ handlers/      # ObtenerOrden, ListarOrdenes
│       │       ├── events/ handlers/      # PagoCompletado, PagoFallido, InventarioReservado
│       │       ├── saga/                   # OrdenSaga (orquestación CQRS)
│       │       ├── dto/                    # CrearOrdenDto, ActualizarEstadoOrdenDto
│       │       ├── order.controller.ts
│       │       ├── order.service.ts
│       │       ├── order.entity.ts         # status, currency, direccion_envio (jsonb), coupon_code, discount_percent, discount_amount, free_shipping, subtotal
│       │       ├── order-item.entity.ts
│       │       ├── coupon.entity.ts        # code (unique), discount_percent, usage_limit, valid_from/until, min_order_amount, free_shipping, per_user_limit
│       │       ├── coupon-usage.entity.ts  # userId, couponId, orderId — registro de uso por usuario
│       │       ├── coupon.service.ts       # Validación, aplicación (contador usos), CRUD, límite por usuario
│       │       ├── coupon.controller.ts    # GET /coupons/validate, POST /coupons/apply, CRUD
│       │       ├── order-event-listener.service.ts  # Bridge Redis Streams → EventBus
│       │       ├── contabilidad/          # Comprobantes contables → Odoo por RPC: comprobante-contable.entity.ts (comprobantes_contables), contabilidad-sync.service.ts (factura, cobro, envío, COGS y reversos; consumer group contabilidad-sync; cron de reintentos), contabilidad.controller.ts (GET/POST comprobantes, admin)
│       │       ├── order-pdf.service.ts   # Genera HTML imprimible de la orden
│       │       ├── stats.controller.ts    # GET /stats/revenue, /stats/orders-by-status, /stats/top-products, /stats/ticket-average, /stats/sales-by-locality, /stats/sales-by-payment-method, /stats/shipping
│       │       ├── stats.service.ts       # Agregaciones SQL para dashboard admin (revenue, orders, products, ticket, province, payment, envíos/entregas)
│       │       └── app.module.ts
│       │
│       ├── payment-service/                # payment-service (puerto 3003)
│       │   └── app/
│       │       ├── dto/                    # CrearPagoDto, WebhookPagoDto
│       │       ├── app.controller.ts       # POST /payments/create, /payments/webhook, /payments/mock-complete
│       │       ├── payment.service.ts      # EnZona + Transfermóvil + Odoo + Redis
│       │       ├── payment.entity.ts       # idempotency_key (unique), enzona_transaction_id
│       │       ├── webhook-event.entity.ts
│       │       ├── circuit-breaker.service.ts  # Opossum wrappers (EnZona + Odoo)
│       │       ├── payment-polling.service.ts  # Seguimiento de webhooks
│       │       ├── idempotency.interceptor.ts  # X-Idempotency-Key (Redis-backed)
│       │       ├── interfaces/             # enzona-service.interface
│       │       └── app.module.ts
│       │
│       ├── inventory-service/              # inventory-service (puerto 3004)
│       │   └── app/
│       │       ├── inventory.controller.ts  # GET + POST /validate-stock
│       │       ├── inventory-sync.service.ts     # Reserva, deducción, liberación + Odoo stock.picking + DLQ persistente
│       │       ├── inventory-item.entity.ts      # stock_disponible, stock_reservado, stock_minimo
│       │       ├── stock-reservation.entity.ts   # order_id, product_id, quantity, status
│       │       ├── dlq-mensaje.entity.ts         # tipo, origen, order_id, product_id, payload, error, intentos, estado
│       │       ├── circuit-breaker.service.ts
│       │       ├── inventory-event-listener.service.ts  # Escucha order.created
│       │       ├── dto/
│       │       └── __tests__/
│       │
│       └── notification-service/          # notification-service (puerto 3005)
│           └── app/
│               ├── notification.controller.ts
│               ├── notification-queue.service.ts  # Email (SMTP + Gmail API), push, SMS, in-app + DLQ
│               ├── gmail-api.provider.ts           # Gmail API REST/OAuth 2.0 (zero deps, https nativo)
│               ├── notification.entity.ts         # UUID, tipo, destinatario, status, dedupKey
│               ├── dto/
│               └── __tests__/
│
├── backend-e2e/                            # E2E tests del gateway (~100 tests)
│   └── src/ecommerce-backend/
│       ├── app.e2e-spec.ts                 # Auth flow (register/verify-email/login/logout/refresh/profile)
│       ├── checkout-flow.e2e-spec.ts       # Carrito → Checkout → Pago completo
│       ├── catalog-stock.e2e-spec.ts       # Catálogo + Stock + Inventario
│       ├── inventory-deduction.e2e-spec.ts # Deducción inventario tras pago
│       ├── product-crud.e2e-spec.ts       # CRUD Productos (admin) + permisos
│       ├── coupon.e2e-spec.ts              # Cupones CRUD + validación + permisos
│       ├── orders.e2e-spec.ts              # Órdenes listar/detalle/PDF + estados
│       ├── reviews.e2e-spec.ts             # Reseñas CRUD + validaciones
│       ├── admin-users.e2e-spec.ts         # Admin usuarios + auditoría
│       ├── exchange-rates.e2e-spec.ts      # Tipos de cambio + conversión
│       ├── notifications.e2e-spec.ts       # Notificaciones + DLQ + retry
│       └── pickup-locations.e2e-spec.ts   # Puntos de recogida + permisos

libs/
├── enzona-sdk/                             # @project/enzona-sdk
│   └── src/                                # EnzonaService (real) + EnzonaMockService (mock) → EnzonaModule auto-selecciona
├── odoo-client/                            # @project/odoo-client
│   └── src/                                # OdooService (JSON-RPC: create, searchRead, update, delete, read) + OdooModule
├── redis/                                  # @project/redis
│   └── src/                                # RedisService (publish/subscribe, Streams XREADGROUP, cache, circuit breaker) + RedisModule + channels.ts (EventChannels: 14 canales de eventos)
├── outbox/                                 # @project/outbox
│   └── src/                                # OutboxService + OutboxMensajeEntity (UUID v4, PostgreSQL) — guardarTransaccional (QR compartido), DLQ (deadLettered, onDLQ, obtenerDeadLettered, reintentarDeadLettered)
├── db/                                     # @project/db
│   └── src/                                # createTypeOrmConfig (connection pooling configurable), TypeOrmExceptionFilter
├── health/                                 # @project/health
│   └── src/                                # HealthModule (Redis, Database, Odoo indicators)
├── observability/                          # @project/observability
│   └── src/                                # CorrelationIdMiddleware, ObservabilityInterceptor, JsonLoggerService, OTel setup
├── env-validator/                          # @project/env-validator
│   └── src/                                # EnvValidatorService (validación de vars al inicio, requeridas por servicio)
├── contracts/                              # @project/contracts
│   └── src/                                # ORDER_STATUSES/OrderStatus, EstadoOrden y PAYMENT_STATUSES/PaymentStatus (fuente única)
├── service-auth/                           # @project/service-auth
│   └── src/                                # ServiceJwtGuard (global), @Public, @Roles para microservicios
└── app-modules/                            # @project/app-modules
    └── src/                                # Wrapper modules (proxy, users, seed)

scripts/
├── backup.sh                               # Backup automático Docker (pg_dump + Redis BGSAVE + Odoo zip, cada 6h)
└── backup-local.sh                         # Backup manual desde host (con --restore)
```

---

## 🚀 Inicio Rápido

### Prerrequisitos

- Node.js 20+
- Yarn 1.22+
- PostgreSQL 15 (local o Docker)
- Redis 7 (local o Docker)
- Odoo 18 (local o Docker)

### Instalación

```bash
# Clonar e instalar dependencias
cd d:/spec-it-mono
yarn install
```

### Desarrollo local

```bash
# Levantar servicios externos (Redis, PostgreSQL, Odoo)
docker-compose up -d redis postgres odoo

# Gateway + Frontend concurrentemente
yarn dev:all

# O por separado
yarn ecom:backend:dev       # Gateway en puerto 3000
yarn ecom:frontend:dev      # Frontend en puerto 4200

# Todos los microservicios concurrentemente
yarn service:all

# Microservicios individuales
yarn ecom:service:product       # http://localhost:3001
yarn ecom:service:order         # http://localhost:3002
yarn ecom:service:payment       # http://localhost:3003
yarn ecom:service:inventory     # http://localhost:3004
yarn ecom:service:notification  # http://localhost:3005
```

> **Nota**: Los microservicios deben estar corriendo para que el gateway pueda reenviar las peticiones del frontend.

### Base de datos

> **Importante**: `synchronize: false` en todos los entornos. Las tablas se crean exclusivamente mediante migraciones TypeORM — nunca auto-sincronizar.

```bash
yarn db:create       # Crear base de datos
yarn db:migrate      # Ejecutar migraciones (crea todas las tablas base + índices + FKs + seed data)
yarn db:seed         # Cargar datos iniciales (admin + productos demo)
yarn db:reset        # Reset completo (drop + create + migrate + seed)
yarn db:drop         # Eliminar base de datos
```

#### Migraciones disponibles

TypeORM (`apps/ecommerce-enterprise/backend/services/product-service/src/migrations/`):

| Migración | Descripción |
|-----------|-------------|
| `CreateInitialSchema` | Crea las **16 tablas base** — `users`, `revoked_tokens`, `products`, `exchange_rates`, `resenas`, `orders`, `order_items`, `coupons`, `pickup_locations`, `payments`, `webhook_events`, `inventory_items`, `stock_reservations`, `notifications`, `outbox_mensaje`, `evento_auditoria` — con índices, FKs y constraints |
| `AddCouponUsageAndPerUserLimit` | Crea `coupon_usages` (userId, couponId, orderId), agrega `per_user_limit` a `coupons` (default: 1) |
| `AddMfaColumnsAndPaymentUserId` | Agrega `mfa_enabled` + `totp_secret` + `email_verificado` + `activation_token` (unique) a `users`; `user_id` + `sender_phone` a `payments` |
| `AddActivationTokenExpiration` | Agrega `activation_token_expires_at` (timestamptz) a `users` — los tokens de verificación expiran a las 24h |
| `AddResetTokenColumns` | Agrega `reset_token` (varchar 255, unique) y `reset_token_expires_at` (timestamptz) a `users` — tokens de reset expiran a la 1h |
| `AddEspecificacionesImagenes` | Agrega `especificaciones` (jsonb) y `imagenes` (simple-array) a `products` — atributos de `product.template.attribute.line` de Odoo + URLs de imágenes adicionales |
| `AddOrdersLogisticsColumns` | Agrega `tracking_number`, `carrier`, `shipping_cost`, `shipped_at`, `delivered_at` a `orders` — la entidad las declaraba pero nunca se materializaron (los SELECT fallaban con *column does not exist*) |
| `CreateOrderStatusHistory` | Crea `order_status_history` (`order_id`, `from_status`, `to_status`, `user_id`, `user_name`, `timestamp`) con índices por orden y fecha — historial de transiciones para el panel admin |
| `AlignOutboxMensajeSchema` | Alinea `outbox_mensaje` con `OutboxMensajeEntity`: renombra heredadas snake_case → camelCase, normaliza tipos, convierte `id` a UUID (solo si todos los valores son UUID válidos) y aplica defaults/NOT NULL. Idempotente |
| `CreateFunnelEvents` | Crea `funnel_events` (`event_type`, `session_id`, `user_id`, `path`) con índice por tipo/fecha — embudo de conversión del dashboard |
| `AddTrackingUrlToOrders` | Agrega `tracking_url` a `orders` — enlace de seguimiento (propio o de la mensajería) |
| `AddTrackingSequence` | Crea la secuencia `order_tracking_seq` y el índice único `idx_orders_tracking_unique` en `tracking_number` — guías propias del seguimiento (`SP-2026-000123`) |
| `AddSegmentoYNotasAUser` | Agrega `segmento` (varchar 30) y `notas` (text) a `users` — CRM de clientes (segmentación y notas) |
| `AddProductCostPrice` | Agrega `cost_price` (numeric 12,2, default 0) a `products` — coste unitario sincronizado desde Odoo (`standard_price`) para calcular margen en Análisis; `select: false` para no exponerlo en el catálogo público |
| `CreateAnalyticsSnapshots` | Crea `analytics_snapshots` (`etiqueta`, `dias`, `desde`, `hasta`, `kpis` jsonb, `"creadoPor"`) con índice por fecha — fotos de KPIs para comparar contra un momento anterior |

Adicionales:

| Migración | Ubicación | Descripción |
|-----------|-----------|-------------|
| `CreateOutboxAndEventoAuditoria` | `src/migrations/` (raíz) | Crea `outbox_mensaje` y `evento_auditoria` con índices |
| `CreateDlqMensaje` | `backend/services/inventory-service/src/migrations/` | Crea `dlq_mensaje` (dead-letter queue) del inventory-service |
| `add_order_logistics` | `backend/migrations/20261020_add_order_logistics.sql` | SQL idempotente: columnas de logística + `currency`/`coupon_code`/descuentos/`subtotal`/`version` en `orders` y amplía el CHECK de `status` a 8 valores |
| `add_order_refunded` | `backend/migrations/20261021_add_order_refunded.sql` | SQL idempotente: reemplaza `orders_status_check` para incluir `refunded` (flujo de devoluciones) |
| `add_configuracion_tienda` | `backend/migrations/20261022_add_configuracion_tienda.sql` | SQL idempotente: crea `configuracion_tienda` (datos de tienda, impuestos, costos de envío por provincia, métodos de pago activos) + fila por defecto. **Nota**: no está registrada en `data-source.ts`; se aplica manualmente con `psql -f` |
| `SeedShippingZones` | `src/migrations/` (raíz) | Siembra una zona nacional con las 16 provincias (tarifa plana editable) cuando `shipping_zones` está vacía — evita que el checkout cotice tarifa 0 |
| `CreateShippingLocalidades` | `src/migrations/` (raíz) | Crea `shipping_localidades` (`provincia`, `municipio`, `nombre`, `tarifa_fija`, `activo`) con índice por provincia — segundo nivel de tarifa por pueblo sobre las zonas provinciales |
| `SeedShippingLocalidadesIslaJuventud` | `src/migrations/` (raíz) | Siembra las **26 localidades** de Isla de la Juventud con la tarifa de la zona nacional (350.00 CUP) y activas; idempotente. Las tarifas por pueblo se ajustan luego desde `/admin/shipping-zones` |
| `AddContactoToConfiguracionTienda` | `src/migrations/` (raíz) | Crea `configuracion_tienda` si no existe y agrega `emailContacto`/`telefonoContacto`/`direccionContacto` (columnas camelCase entrecomilladas) — idempotente |
| `CreateRolesYPermissions` | `src/migrations/` (raíz) | Crea `permissions`, `roles` y `role_permissions`; siembra 38 permisos en 9 módulos y 4 roles del sistema con sus permisos (`ON CONFLICT DO NOTHING`, idempotente) |
| `CreateStaticQrPayments` | `src/migrations/` (raíz) | Crea `static_qr_payments` — bandeja de pagos del QR estático de EnZona: transacción única, monto/moneda, estado `unassigned`/`assigned`/`ignored`, vínculo a pago/orden y payload original; índices por estado, monto y fecha |
| `CreateComprobantesContables` | `src/migrations/` (raíz) | Crea `comprobantes_contables` — registro ligero de los comprobantes que el ecommerce emite en Odoo por RPC (factura, cobro, ingreso de envío, COGS, nota de crédito y reversos): estado, `odoo_id`, `odoo_ref`, payload, intentos; índice único `(order_id, COALESCE(payment_id,0), tipo)` |

### Comprobantes contables → Odoo

Odoo es el libro contable; el ecommerce solo guarda un registro ligero en `comprobantes_contables` (estado, `odoo_id`, reintentos). `ContabilidadSyncService` (order-service, consumer group `contabilidad-sync`) escucha `payment.completed` y `payment.refunded`:

- **factura_venta**: `account.move` `out_invoice` (ref `ECOMP-FACT-{orderId}`), líneas al 7100 con ITBIS 10% **por encima** del precio neto, publicada.
- **cobro**: `account.payment.register` por el importe de mercancía en diario banco (1110) si el método es `enzona*`/`transfermovil`, o caja (1100) en otro caso; queda abierta la CxC del ITBIS.
- **ingreso_envio**: asiento Dr banco/caja / Cr 7900 por el envío cobrado (no va en la factura).
- **costo_venta**: asiento Dr 5100 / Cr 1300 por Σ `quantity × cost_price`.
- **nota_credito / reembolso_pago / reverso_envio / reverso_costo_venta**: al recibir `payment.refunded`.

Los fallos de Odoo dejan el comprobante en `error` y el cron `*/5 * * * *` reintenta hasta 5 veces (luego `fallido`); se puede reintentar a mano desde `POST /api/v1/orders/:id/comprobantes/:comprobanteId/reintentar`. Cuentas, impuesto y diarios se resuelven en Odoo por código/tipo y se pueden sobreescribir con las variables `ODOO_ACCOUNT_*`, `ODOO_TAX_ITBIS_SALE_ID` y `ODOO_JOURNAL_*_ID`.

**Cómo saber que toda la contabilidad está procesada:** el Dashboard (`/admin`) muestra la tarjeta **Contabilidad → Odoo** con el estado global ("Contabilidad al día" o "N pendientes de sincronizar"), los contadores por estado (`pendiente`/`sincronizado`/`error`/`fallido`), la cobertura `facturas sincronizadas / órdenes pagadas`, las órdenes pagadas sin factura emitida y la tabla de comprobantes atascados con botón **Reintentar**. El mismo dato se expone en `GET /api/v1/contabilidad/resumen` (admin). La contabilidad está al día cuando no hay filas en `pendiente`/`error`/`fallido` y toda orden con pago `completed` (con base imponible > 0) tiene su `factura_venta` en `sincronizado`. El detalle de cada orden (`/admin/orders/:id`) lista sus comprobantes con su referencia de Odoo y permite reintentar los no sincronizados.

### Scripts de Odoo

```bash
yarn odoo:set            # Configurar tipo de producto en Odoo
yarn odoo:storable       # Convertir productos a tipo almacenable
yarn odoo:smoke          # Smoke test de conexión (autenticación + lectura)
yarn odoo:smoke2         # Smoke test extendido
yarn existe:al4          # Verificar stock en ubicación AL4
```

### Tests

```bash
# Lint (gateway, 5 microservicios, env-validator y frontend)
yarn nx run-many --target=lint --all

# Unit tests
yarn nx test ecommerce-backend       # Gateway + servicios
yarn nx test product-service
yarn nx test payment-service
yarn nx test order-service
yarn nx test inventory-service
yarn nx test notification-service
yarn nx test ecommerce-frontend

# E2E (requiere servicios levantados)
yarn nx e2e ecommerce-backend-e2e    # Suite completa de E2E del gateway

# Type-checking
npx tsc --project apps/ecommerce-enterprise/backend/tsconfig.app.json --noEmit
npx tsc --project apps/ecommerce-enterprise/frontend/tsconfig.app.json --noEmit

# Tests con cobertura y umbrales (falla si la cobertura baja del suelo fijado en cada jest.config.ts)
npx nx run-many --target=test --all --coverage

# Build de producción
yarn nx build ecommerce-backend       # Gateway → dist/apps/ecommerce-enterprise/backend
yarn nx build ecommerce-frontend      # Frontend → dist/apps/ecommerce-enterprise/frontend
```

#### E2E Tests — Cobertura

Los tests E2E se ejecutan contra el API Gateway levantado (puerto 3000) con todos los microservicios corriendo. Ubicados en `backend-e2e/src/ecommerce-backend/`.

**🔴 Prioridad Alta (flujos críticos de negocio):**

| Archivo | Tests | Flujo cubierto |
|---------|-------|----------------|
| `checkout-flow.e2e-spec.ts` | 12 | Registro → Login → Catálogo → Crear orden → Crear pago → Consultar pago → Validaciones 400/401 |
| `catalog-stock.e2e-spec.ts` | 11 | Listar productos → Producto por ID → Catálogo completo → Con stock → Categorías → Inventario → Validate-stock → Protección 401 |
| `inventory-deduction.e2e-spec.ts` | 7 | Stock inicial → Crear orden → Crear pago con items → Validar stock post-pago → Stock insuficiente → Campos inventario |
| `product-crud.e2e-spec.ts` | 10 | Create → Read → Update → Delete producto (admin) → Protección 403 no-admin → Validación DTO |
| `coupon.e2e-spec.ts` | 11 | Crear cupón → Listar → Obtener → Validar → Aplicar → Actualizar → Eliminar → Protección 403 |

**🟡 Prioridad Media (funcionalidades importantes):**

| Archivo | Tests | Flujo cubierto |
|---------|-------|----------------|
| `orders.e2e-spec.ts` | 9 | Listar → Detalle → PDF/HTML → Cambiar estado (admin) → Paginación → Protección 403 → Estado inválido |
| `reviews.e2e-spec.ts` | 8 | Crear reseña → Reseñas por producto → Por ID → Eliminar → Validación calificación/comentario → 401 |
| `admin-users.e2e-spec.ts` | 8 | Listar usuarios → Cambiar rol → Auditoría → Rol inválido → Protección 403/401 |
| `exchange-rates.e2e-spec.ts` | 7 | Tasas → Convertir CUP/MLC/USD → Moneda inválida → Crear tasa (admin) → Protección 403/401 |
| `notifications.e2e-spec.ts` | 8 | Crear → Listar → Filtrar estado → Por ID → Procesar → Dead-lettered → Retry → Validación DTO |
| `pickup-locations.e2e-spec.ts` | 9 | Listar activos → Crear → Obtener → Listar todos → Actualizar → Protección 403/401 |

**Existente (auth):**

| Archivo | Tests | Flujo cubierto |
|---------|-------|----------------|
| `app.e2e-spec.ts` | 9 | Register → Login → Credenciales inválidas → DTO inválido → Profile → Sin token → Health → Logout → Token revocado |

**Total: ~100 pruebas E2E** cubriendo todos los endpoints y flujos críticos del backend.

> **Nota**: Los tests E2E usan `supertest` contra la app NestJS real (`AppModule`), no requieren `RUN_E2E` y levantan el servidor internamente.

### URLs Disponibles

| Servicio | URL | Descripción |
|----------|-----|-------------|
| Frontend | http://localhost:4200 | Aplicación Angular |
| API Gateway | http://localhost:3000/api/v1 | NestJS Gateway + Auth + Proxy |
| Swagger Docs | http://localhost:3000/docs | Documentación OpenAPI (solo desarrollo/staging) |
| Product Service | http://localhost:3001/api/v1/products | CRUD de productos |
| Order Service | http://localhost:3002/api/v1/orders | Gestión de órdenes |
| Payment Service | http://localhost:3003/api/v1/payments | Pagos con EnZona / Transfermóvil |
| Inventory Service | http://localhost:3004/api/v1 | Inventario |
| Notification Service | http://localhost:3005/api/v1 | Notificaciones |

---

## ✅ Funcionalidades Implementadas

### Frontend (Angular 20)

- ✅ **Standalone Components** (0 NgModules)
- ✅ **Zoneless Change Detection** (`provideZonelessChangeDetection`) — polyfill `zone.js` eliminado de `project.json`
- ✅ **EnZona Two-Step Payment Flow** (completar creación con confirmación)
- ✅ **Circuit Breaker Patterns** para pagos y operaciones con Odoo
- ✅ **Cache Backend - Frontened** usando cookies httpOnly
- ✅ **ChangeDetectionStrategy.OnPush** en los 29 componentes
- ✅ **Signals** para gestión de estado (signal, computed, effect)
- ✅ **Lazy Loading** por feature con `loadChildren`
- ✅ **HTTP Interceptors** (auth con cookies httpOnly + withCredentials, error con auto-refresh deduplicado en 401 + retry exponencial en 5xx, loading)
- ✅ **Auth Guard** (async — verifica perfil contra backend antes de conceder acceso) + **Admin Guard** para rutas protegidas
- ✅ **Tailwind CSS v4** (`@use "tailwindcss"`)
- ✅ **proxy.conf.json** redirige `/api` → `http://localhost:3000`
- ✅ **SSR** con rutas configuradas (catálogo/auth=Server, carrito/checkout=Client)
- ✅ **Reverse-proxy robusto** en `server.ts` con `http-proxy-middleware` v4: `on.error` (502/504 con JSON), `on.proxyRes` (logging 5xx), `cookieDomainRewrite`, `timeout`/`proxyTimeout` 30s
- ✅ **path-to-regexp v8** compatible (`/{*path}` en server.ts)
- ✅ **Multi-moneda** (CUP/MLC/USD) con ExchangeRateService y CupCurrencyPipe
- ✅ **LOCALE_ID es-CU** configurado con `registerLocaleData()` — fechas y pipes en español cubano
- ✅ **i18n** — `TranslationService` + `TransPipe` (`| trans`) con diccionario es-CU (200+ claves en `feature.component.textName`), interpolación `{{param}}`, listo para multiidioma
- ✅ **SEO por página** — `SeoService` con `Title`/`Meta`/Open Graph/Twitter Cards en 8 rutas
- ✅ **ngOptimizedImage** en ProductCard para prevención de CLS y mejor LCP
- ✅ **loading="lazy"** en todas las imágenes de producto (thumbnails, carrito, cuenta, modal vista rápida)
- ✅ **Accesibilidad** — `aria-live` en toastr, `role="dialog"` + `aria-modal` + `Escape` en modales
- ✅ **Navbar responsive** — hamburger menu con breakpoint `md:` para móviles
- ✅ **Zoom táctil** — soporte `touchstart`/`touchmove`/`touchend` en product-detail
- ✅ **Checkout wizard 3 pasos** (Envío → Pago → Confirmar) con dirección cubana completa
- ✅ **Checkout refactorizado** — validadores extraídos a `checkout.validators.ts`, lógica QR a `CheckoutQrService` (~1347→866 líneas)
- ✅ **Pago por QR EnZona** con código QR visual (canvas), countdown de expiración (10 min), WebSocket + polling para confirmación automática
- ✅ **Pago con QR estático EnZona** (`enzona_qr_statico`) — QR único del comercio con monto libre (el cliente lo escribe en la app), sin expiración; WebSocket + polling para confirmar y bandeja de conciliación en `/admin/qr-estatico` para los pagos que no se asocian solos a una orden (ver [`ADR-003`](../../docs/decisiones/ADR-003-qr-estatico-enzona.md))
- ✅ **IDireccion expandida** con `numero`, `entreCalles`, `municipio`, `nombreDestinatario`, `telefono` + `PROVINCIAS_CUBA`
- ✅ **Validación teléfono cubano** (formato `5 XXX XXXX` o `+53 5 XXX XXXX`) y carnet de identidad (11 dígitos con dígito verificador)
- ✅ **Cupones de descuento** con validación server-side exclusiva (sin fallback hardcodeado — si el backend no responde, muestra "Servicio no disponible")
- ✅ **Cupón por usuario** — límite de usos por usuario (`perUserLimit`, default: 1), un cupón por compra; al procesar la orden se registra `CouponUsage` y en la siguiente transacción el usuario puede usar otro cupón
- ✅ **Cupón UI** en checkout sidebar (input + botón Aplicar, badge verde con remover, errores inline)
- ✅ **Envío gratis** above 5000 CUP o con cupón ENVIOGRATIS
- ✅ **Tarifa por pueblo (localidades)** — segundo nivel de envío: provincias con pueblos configurados (p. ej. Isla de la Juventud) muestran un selector **Pueblo** en el checkout con su tarifa propia; el resto de provincias se resuelve por zona provincial (La Habana y Mayabeque intactas) y, si ningún pueblo coincide, se usa la tarifa de la zona como fallback
- ✅ **Carrito persistente** (localStorage) con wishlist y multi-moneda
- ✅ **Direcciones guardadas** (localStorage, autocompletar al checkout)
- ✅ **Métodos de pago guardados** (CRUD con predeterminado, localStorage)
- ✅ **Lista de deseos** (grid con imagen, precio, mover al carrito)
- ✅ **Gráfico de gastos** por mes (barras proporcionales en Account)
- ✅ **Avatar editable** (subir foto real, localStorage)
- ✅ **Checkout Success** dinámica: lee el callback de EnZona (`checkout-callback.ts`), consulta el estado del pago al backend (polling hasta estado terminal) y muestra verificando/exito/fallo/reembolsado/proceso + detalle de orden (items, dirección, método de pago)
- ✅ **Checkout Cancel** dinámica: distingue fallo de pago (`failed`) de cancelación del usuario según el backend; si el pago llegó a completarse redirige a `/checkout/success` (caso defensivo). Botón "Reintentar Pago"
- ✅ **Duplicar y pagar** — botón en el detalle de la orden que reemplaza el carrito con los artículos del pedido y precarga dirección, tipo de envío, punto de recogida, método de pago, notas y moneda en el checkout (`/checkout?duplicar=<id>`), sin retener stock: la orden nueva se crea al confirmar, con stock y precios revalidados
- ✅ **Transfermóvil** (pago automático vía API con redirect + webhook)
- ✅ **ProductCard** component reutilizable con etiquetas (oferta/nuevo/popular)
- ✅ **SafeUrlPipe** para sanitizar imágenes data-URL de Odoo
- ✅ **PasswordToggle** component para mostrar/ocultar contraseña
- ✅ **Ruta reset-password** — componente `ResetPasswordComponent` con formulario de nueva contraseña vía token
- ✅ **Forgot-password flow** — `ForgotPasswordComponent` solicita reset vía `POST /auth/forgot-password`; `ResetPasswordComponent` completa el reset con token (1h TTL, no revela si el email existe)
- ✅ **Invitación al panel** — ruta pública `/invitacion?token=...` (`InvitacionComponent`): valida el token contra `GET /auth/invitacion` antes de mostrar el formulario, pide contraseña + confirmación con política fuerte y acepta vía `POST /auth/invitacion`
- ✅ **AdminUsers con invitaciones** — `AdminService` (`obtenerRoles`, `invitarUsuario`, `reinvitarUsuario`); el formulario de invitación ofrece los 4 roles del panel (fallback a lista local si `/admin/roles` falla)
- ✅ **cerrarSesion llama backend** — El método `cerrarSesion()` en `AuthService` invoca `POST /auth/logout` antes de limpiar estado local
- ✅ **Panel admin expandido** — 16 secciones: Productos (solo lectura/Odoo), Órdenes (cambio estado + exportación CSV), **Detalle de orden** (pago, reembolso, historial, enviar/entregar), Usuarios (cambio rol + activo), Cupones (CRUD), Inventario (sync/retry Odoo + CSV), Tasas de cambio, Reseñas (moderación), Puntos de recogida (CRUD+toggle), **Configuración de tienda**, Auditoría, **Estadísticas**, **Conciliación EnZona** (importación de Excel + diferencias) y **QR estático** (QR imprimible + bandeja de conciliación) — protegido con `adminGuard`
- ✅ **Dashboard admin profesional** — KPIs de resumen (hoy / mes en curso / mes anterior), gráfico barras ingresos/órdenes por día (Chart.js + ng2-charts), ingresos mensuales, donut órdenes por estado, **embudo de conversión** (visitas → carrito → checkout → compra), top categorías, activity feed (audit), alertas stock bajo (Crítico/Bajo), top 5 productos vendidos y botones de exportación CSV; backend: `StatsController` (`GET /stats/revenue`, `/stats/revenue-monthly`, `/stats/summary`, `/stats/funnel`, `/stats/orders-by-status`, `/stats/top-products`, `/stats/top-categories`, `/stats/ticket-average`, `/stats/sales-by-locality`, `/stats/sales-by-payment-method`, `/stats/shipping`) + `GET /inventory/low-stock` — definiciones y fórmulas de las métricas logísticas en `METRICAS_ENVIO_Y_ENTREGA.md` (raíz del repo)
- ✅ **Productos = Odoo (solo lectura)** — CRUD de productos eliminado del admin; OdooSyncService sincroniza cada 5 min y es la única fuente de verdad
- ✅ **Categorías dinámicas** — desde API (`/products/categories`) con fallback a lista estática
- ✅ **`.toPromise()` eliminado** — reemplazado por `firstValueFrom()` en todos los servicios
- ✅ **401 concurrentes deduplicados** — `refreshPromiseEnVuelo` a nivel módulo con `.finally()` en error interceptor
- ✅ **Emojis duplicados eliminados** — Botones "Agregar al Carrito" y "Comprar Ahora" ya no muestran 🛒 y ⚡ dobles (emojis existían en traducciones y template)
- ✅ **Imagen de producto no stale** — `ProductDetailComponent` usa `route.paramMap` observable con `takeUntilDestroyed` en vez de `snapshot.paramMap`; al navegar entre productos se resetea imagen, cantidad y tab activa
- ✅ **Audit formateado** — Columna "Detalles" en `/admin/audit` usa `formatDetalles()` que convierte `jsonb` a texto legible; columna "Recurso ID" removida (no existe en la entidad); columna "Usuario" muestra ID + email; badges coloreados por resultado (verde=éxito, rojo=fallo)
- ✅ **Reviews corrigen usuario** — `review-proxy.controller` usa `req.user?.id` (coincide con JWT strategy) en vez de `req.user?.userId` que era `undefined`
- ✅ **Especificaciones de producto** — Columna `especificaciones` (jsonb) sincronizada desde `product.template.attribute.line` de Odoo; columna `imagenes` (simple-array) para URLs adicionales

**Componentes por Feature:**
| Feature | Componentes |
|---------|------------|
| Auth | Login, Register (verificación email), VerifyEmail, ForgotPassword (solicitar reset), ResetPassword (completar reset con token), Invitacion (aceptar invitación al panel vía token) |
| Catálogo | ProductList (filtros, búsqueda, ordenamiento, etiquetas, categorías dinámicas), ProductDetail (reseñas, calificación, zoom táctil, especificaciones, `route.paramMap` reactivo con `takeUntilDestroyed`) |
| Carrito | Cart (agregar, quitar, vaciar, cupones con validación server-side, multi-moneda, costo envío) |
| Checkout | Checkout (wizard 3 pasos: Envío → Pago → Confirmar, cupón UI en sidebar, QR dinámico con countdown y QR estático sin expiración, **precarga desde una orden con `?duplicar=<id>`**), CheckoutQrService (WebSocket + polling; countdown solo en QR dinámico), checkout-callback.ts (lectura defensiva del callback de EnZona), Success (dinámica: consulta estado en backend + detalle orden), Cancel (fallo vs cancelación + reintentar) |
| Cuenta | Account (resumen, direcciones guardadas, métodos de pago, lista de deseos, gráfico gastos), Profile, Settings |
| Órdenes | OrderList, OrderDetail (badges de estado con colores, modal cancelación con `role="dialog"`, descarga PDF de orden, **duplicar y pagar con modal si el carrito ya tiene artículos**) |
| Admin | AdminDashboard (navegación sidebar), AdminOverview (KPIs resumen, ingresos diarios/mensuales, embudo de conversión, top categorías, gráficos Chart.js, actividad reciente, alertas stock, exportación CSV), **AdminStatsDashboard (8 KPIs incl. envío/entrega, gráficos barras ingresos/estado, tablas de ventas por localidad/método pago, mezcla por tipo de envío y envíos por localidad)**, AdminProducts (solo lectura/Odoo), AdminOrders (listado filtrable + exportación), **AdminOrderDetail (`/admin/orders/:id` — pago, reembolso, historial de estados, enviar/entregar)**, AdminUsers (cambio rol + activo, invitaciones invitar/reinvitar al panel con selector de rol), AdminCoupons (CRUD), AdminInventory (sync/retry Odoo + CSV), AdminExchangeRates (tasas), AdminReviews (moderación), AdminPickupLocations (CRUD+toggle), **AdminShippingZones (`/admin/shipping-zones` — pestañas Zonas provinciales y Localidades/pueblos con tarifa propia)**, **AdminConfig (configuración de tienda: marca, impuesto, envío por provincia, métodos de pago)**, AdminAudit (log), **AdminConciliacion (`/admin/conciliacion` — Excel de EnZona + diferencias)**, **AdminQRStatico (`/admin/qr-estatico` — QR imprimible + bandeja de conciliación del QR estático)** |
| Wishlist | WishlistComponent |
| Shared | Navbar (hamburger responsive), Footer, Badge, LoadingSpinner, Toastr (`aria-live`), BackButton, NotFound, PasswordToggle, ProductCard (`ngOptimizedImage`), QrCodeComponent |

### Backend — API Gateway (puerto 3000)

#### Autenticación y usuarios

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/v1/auth/login` | POST | Inicio de sesión (emite cookies httpOnly, 5 req/min; **MFA obligatorio para admin** — error 401 si `mfaEnabled=false` y `rol=admin`) |
| `/api/v1/auth/register` | POST | Registro (activo:false, emite `user.registered` a Redis, envía email de verificación, 5 req/min, contraseña robusta requerida) |
| `/api/v1/auth/verify` | GET | Verifica email con token de activación (`?token=XXX`, pone `emailVerificado:true` + `activo:true`) |
| `/api/v1/auth/resend-verification` | POST | Reenvía email de verificación (3 req/min) |
| `/api/v1/auth/refresh` | POST | Rotación de refresh token (cookie httpOnly, 10 req/min) |
| `/api/v1/auth/logout` | POST | Cerrar sesión (revoca tokens desde cookie + limpia cookies) |
| `/api/v1/auth/forgot-password` | POST | Solicitar reset de contraseña (genera token UUID con 1h TTL, publica evento vía Outbox; no revela si el email existe) |
| `/api/v1/auth/reset-password` | POST | Resetear contraseña con token válido (valida token + expiración, hashea nueva contraseña, limpia token) |
| `/api/v1/auth/invitacion` | GET | Valida el token de invitación al panel (UUID con TTL de **72 horas**) antes de mostrar el formulario (`?token=XXX`) |
| `/api/v1/auth/invitacion` | POST | Acepta la invitación con `{token, password}` (5 req/min): valida token/expiración, aplica la política de contraseña fuerte y activa la cuenta |
| `/api/v1/auth/profile` | GET | Perfil del usuario autenticado |
| `/api/v1/auth/mfa/setup` | POST | Configurar MFA (genera secreto TOTP + URI + base32) |
| `/api/v1/auth/mfa/verify` | POST | Verificar código MFA |
| `/api/v1/auth/mfa/enable` | POST | Activar MFA tras verificar código |
| `/api/v1/auth/mfa/disable` | POST | Desactivar MFA |
| `/api/v1/users/me` | GET | Obtener perfil del usuario autenticado (via JWT) |
| `/api/v1/users/:id` | GET | Obtener usuario (admin o el propio usuario) |
| `/api/v1/users/:id` | PATCH | Actualizar usuario (admin o el propio usuario; **`rol` no es editable aquí** — evita escalada de privilegios) |
| `/api/v1/users/:id/password` | PATCH | Cambiar contraseña (valida la actual con bcrypt) |
| `/api/v1/users/:id` | DELETE | Eliminar la cuenta (admin o el propio usuario) |
| `/api/v1/admin/users/count` | GET | Cantidad total de usuarios (admin) |
| `/api/v1/admin/users/kpi` | GET | KPIs de clientes — total, altas del mes y del mes anterior, excluyendo `admin` (admin) |
| `/api/v1/admin/users/export` | GET | Exportar clientes a CSV (admin) |
| `/api/v1/admin/users` | GET | Listar todos los usuarios (admin) |
| `/api/v1/admin/users/:id/rol` | PATCH | Cambiar el rol de un usuario; valida contra los roles de la tabla `roles` + los roles legacy (`usuarios:editar`) |
| `/api/v1/admin/users/:id/activo` | PATCH | Activar o desactivar un usuario; rechaza desactivar la propia cuenta (admin) |
| `/api/v1/admin/users/invitar` | POST | Invitar a un usuario al panel: crea la cuenta sin contraseña (hash de UUID aleatorio, `activo:false`) y publica `user.invited` por Outbox (`usuarios:crear`) |
| `/api/v1/admin/users/:id/reinvitar` | POST | Reenviar la invitación a un usuario que aún no aceptó (token nuevo, TTL 72 h) (`usuarios:crear`) |
| `/api/v1/admin/roles` | GET | Listar roles con sus permisos (`usuarios:ver`) |
| `/api/v1/admin/roles` | POST | Crear rol custom: nombre en `^[a-z][a-z0-9_]{2,49}$` + permisos `modulo:accion` (`usuarios:editar`) |
| `/api/v1/admin/roles/permisos` | GET | Catálogo de los 38 permisos disponibles agrupados por módulo (`usuarios:ver`) |
| `/api/v1/admin/roles/:id` | PATCH | Actualizar displayName/permisos de un rol (los roles del sistema son inmutables) (`usuarios:editar`) |
| `/api/v1/admin/roles/:id` | DELETE | Eliminar un rol sin usuarios asignados; los 4 roles del sistema son inmutables (`usuarios:editar`) |

**Seguridad en autenticación**:
- **Cookies httpOnly**: Los tokens JWT se almacenan en cookies `httpOnly + Secure + SameSite=Strict` (producción) emitidas desde el backend. El frontend nunca accede directamente a los tokens, eliminando el riesgo de robo por XSS.
- **Compatibilidad**: La estrategia JWT acepta tokens tanto desde la cookie `access_token` como del header `Authorization: Bearer` (para API clients que no usan cookies).
- **Rotación sin downtime**: `JWT_SECRET_PREVIOUS` y `JWT_REFRESH_SECRET_PREVIOUS` permiten rotar claves sin invalidar sesiones activas (grace period = expiración del token).
- **Rate limiting por userId**: `UserAwareThrottlerGuard` limita por `userId` para autenticados, por IP para anónimos.
- **Rate limiting**: `@Throttle` en login/register (5 req/min) y refresh (10 req/min) protege contra fuerza bruta.
- **MFA obligatorio para admins**: Login bloqueado si `rol === 'admin' && !mfaEnabled` (PCI DSS Req. 8.3).
- **AuthGuard async**: El guard del frontend espera la verificación del perfil antes de conceder acceso — ya no retorna `true` inmediatamente por la existencia de un token.
- **Verificación de email**: El registro crea usuarios con `activo:false` + `emailVerificado:false`, genera un UUID como `activationToken` con expiración de **24 horas** (`activation_token_expires_at`) y publica el evento `user.registered` en Redis. El `notification-service` escucha este evento y envía un email con el enlace `FRONTEND_URL/auth/verify?token=XXX`. Al hacer clic, el backend activa la cuenta (`emailVerificado:true`, `activo:true`). Si el token expiró, se invalida y el usuario debe solicitar uno nuevo vía `POST /auth/resend-verification`. El login rechaza usuarios con email no verificado.
- **Forgot/Reset password**: `POST /auth/forgot-password` recibe un email; si el usuario existe, genera un UUID como `reset_token` con expiración de **1 hora** (`reset_token_expires_at`) y publica un evento vía Outbox para envío de email. Si el email no existe, retorna éxito igualmente (no revela si el email está registrado — previene enumeración de usuarios). `POST /auth/reset-password` valida el token y su expiración, hashea la nueva contraseña con bcrypt, y limpia el `reset_token` del usuario. El frontend muestra `ForgotPasswordComponent` con input de email y `ResetPasswordComponent` con formulario de nueva contraseña (accedido vía `/auth/reset-password?token=XXX`).
- **Invitación al panel sin contraseña**: `POST /admin/users/invitar` crea el usuario con `passwordHash = bcrypt(randomUUID)` y `activo:false`, genera un `activationToken` UUID con **72 h de TTL** y publica `user.invited` vía Outbox. El `notification-service` envía el enlace `FRONTEND_URL/invitacion?token=XXX`; `POST /auth/invitacion` fija una contraseña fuerte (8+, mayúscula, minúscula, dígito, especial) y activa la cuenta. `POST /admin/users/:id/reinvitar` emite un token nuevo si el anterior expiró.
- **RBAC granular (M8)**: `RolesGuard` evalúa en orden — bypass si el JWT es `admin`, luego `@Roles(...)`, luego `@Permission(modulo, accion)` contra `role_permissions` (caché en memoria 60 s con invalidación al editar roles). Si la consulta de permisos falla, **deniega** (falla cerrada) listando los permisos faltantes como `modulo:accion`. 30 endpoints del gateway ya llevan `@Permission` (roles, usuarios, pedidos, productos, configuración, auditoría).

#### Cupones y Descuentos

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/v1/coupons` | GET | Listar todos los cupones |
| `/api/v1/coupons/validate?code=X&orderAmount=Y&userId=Z` | GET | Validar un cupón (activos, vigentes, con uso disponible, límite por usuario) |
| `/api/v1/coupons/apply` | POST | Aplicar cupón (valida + incrementa contador de usos) |
| `/api/v1/coupons` | POST | Crear cupón (admin) |
| `/api/v1/coupons/:id` | GET | Obtener cupón por ID |
| `/api/v1/coupons/:id` | PATCH | Actualizar cupón |
| `/api/v1/coupons/:id` | DELETE | Eliminar cupón |

**Flujo de cupón en checkout**:
1. Frontend ingresa código → `GET /coupons/validate?code=BIENVENIDO10&orderAmount=500&userId=42`
2. Backend valida: activo, vigente, usos globales disponibles, monto mínimo, **límite por usuario** (`perUserLimit`) → retorna `% descuento + freeShipping + perUserLimit`
3. Si el backend no responde → se muestra "Servicio no disponible" (no se aceptan cupones sin verificación server-side)
4. Al procesar orden → `couponCode`, `discountPercent`, `discountAmount`, `freeShipping` se persisten en `Order`; se registra `CouponUsage` (userId, couponId, orderId) en la misma transacción
5. El usuario solo puede usar el cupón `perUserLimit` veces (default: 1). En la siguiente transacción puede usar otro cupón distinto
6. Al crear pago → `discountAmount` se envía a EnZona como descuento real en el payload

**Cupones predefinidos (seed)**:

| Código | Descuento | Descripción | Envío gratis | Monto mín. |
|--------|-----------|-------------|-------------|------------|
| `BIENVENIDO10` | 10% | Descuento bienvenida | No | $0 |
| `AHORRO20` | 20% | Descuento especial (100 usos) | No | $0 |
| `ENVIOGRATIS` | 0% | Envío gratis | Sí | $5000 |
| `VERANO15` | 15% | Descuento verano (50 usos) | No | $100 |
| `VIP30` | 30% | Exclusivo VIP (10 usos) | No | $1000 |

**Guards**: `JwtAuthGuard` (soporta `@Public()`), `AdminGuard` (verifica firma JWT + rol=admin via `verifyAsync`), `RolesGuard` (RBAC: `@Roles()` + `@Permission(modulo, accion)` resueltos contra `role_permissions`, caché 60 s, falla cerrada)

#### Configuración de tienda

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/v1/configuracion` | GET | Obtener la configuración activa de la tienda (admin) |
| `/api/v1/configuracion` | PATCH | Actualizar la configuración activa (admin) |
| `/api/v1/configuracion/metodos-pago/activar` | PATCH | Activar un método de pago por `metodoId` (admin) |
| `/api/v1/configuracion/metodos-pago/desactivar` | PATCH | Desactivar un método de pago por `metodoId` (admin) |

**Entidad `ConfiguracionTienda`** (tabla `configuracion_tienda`, una fila activa por tienda): `nombre`, `logoUrl`, `monedaPredeterminada` (default `CUP`), `impuestoDefault` (IVA %), `provinciasConImpuesto` (simple-array), `costosEnvioPorProvincia` (jsonb), `metodosPagoActivos` (simple-array), `activo`, `version` (optimistic locking).

> **Nota**: `configuracion_tienda` se crea con la migración SQL `backend/migrations/20261022_add_configuracion_tienda.sql`, que **no está registrada en `data-source.ts`** — debe aplicarse manualmente (`psql -f`) o añadirse como migración TypeORM antes de desplegar.

#### 🔒 Seguridad — Auditoría OWASP Top 10 + PCI DSS (Sept 2026)

Evaluación integral realizada contra OWASP Top 10 (2021) y PCI DSS 4.0. Todas las vulnerabilidades P0–P3 han sido corregidas.

**Vulnerabilidades corregidas (P0 — Críticas):**

| # | Vulnerabilidad | Riesgo | Corrección |
|---|---------------|--------|------------|
| V-01 | `AdminGuard` usaba `jwtService.decode()` sin verificar firma — cualquier JWT forjado con `role:admin` bypassaba el guard | Escalada de privilegios | Reemplazado por `verifyAsync()` con `JWT_SECRET`; corregido campo `rol` (era `role`); soporta cookies httpOnly |
| V-02 | `GET /payments/order/:orderId` era `@Public()` — cualquiera podía consultar pagos de cualquier orden | Fuga datos financieros | Requiere `JwtAuthGuard`; payment-service valida ownership via `x-user-id` header; columna `user_id` agregada a `Payment` |
| V-03 | Webhook Transfermovil no reenviaba header `x-signature` al payment-service | Fraude via webhook falso | Header `x-signature` ahora se propaga al payment-service |
| V-04 | Frontend `adminGuard` concedía acceso con `localStorage.getItem('access_token')` antes de verificar rol | Acceso admin a cualquier usuario | Eliminado fallback localStorage; guard ahora es `async` y verifica `rol === 'admin'` antes de conceder |

**Vulnerabilidades corregidas (P1 — Altas):**

| # | Vulnerabilidad | Corrección |
|---|---------------|------------|
| V-05 | CORS hardcodeado a `localhost:4200` en inventory, notification y order services | CORS desde `CORS_ORIGINS` env var; falla en producción si no está configurado |
| V-06 | Gateway `ValidationPipe` sin `forbidNonWhitelisted` | Agregado `forbidNonWhitelisted: true` — rechaza payloads con campos extra |
| V-07 | Inventory y Notification sin `forbidNonWhitelisted` | Agregado `forbidNonWhitelisted: true` en ambos servicios |
| V-08 | Sin protección CSRF explícita | Implementado **doble submit cookie**: `CsrfMiddleware` genera cookie `csrf_token`, frontend envía `x-csrf-token` header en métodos mutantes; webhooks excluidos |
| V-09 | Payment create sin verificar ownership | Gateway inyecta `user_id` del JWT en el body del pago; payment-service persiste y valida ownership en consultas |

**Vulnerabilidades corregidas (P2 — Medias):**

| # | Vulnerabilidad | Corrección |
|---|---------------|------------|
| V-10 | Sin MFA para cuentas admin (PCI DSS Req. 8.4) | Implementado TOTP MFA: `MfaService` con setup/verify/enable/disable; campos `mfa_enabled` y `totp_secret` en `User`; **MFA obligatorio para admins** — login bloqueado si `rol === 'admin' && !mfaEnabled` (PCI DSS Req. 8.3) |
| V-11 | CSP `unsafe-inline` en estilos | CSP ahora usa **nonce dinámico** por request; eliminado `unsafe-inline` de `script-src` y `style-src` |
| V-12 | Sin rate limiting en endpoints de pago | `@Throttle` en `payments/create` (5/min) y `mock-complete` (3/min) |
| V-13 | `/payments/status` público exponía info del servicio | Ahora requiere `JwtAuthGuard` |
| V-14 | `orderId` sin validación como entero | Agregado `ParseIntPipe` en `@Param('orderId')` |
| V-15 | HSTS sin directiva `preload` | Agregado `; preload` al header HSTS en producción |
| V-16 | Logout no revocaba access token desde cookie httpOnly | Ahora extrae token de `req.cookies.access_token` como fallback |
| V-17 | Contraseñas solo requerían 6 caracteres | Decorador `@IsStrongPassword()`: mínimo 8 caracteres, mayúscula, minúscula, número y carácter especial |

**Vulnerabilidades corregidas (P3 — Bajas):**

| # | Vulnerabilidad | Corrección |
|---|---------------|------------|
| V-18 | `X-XSS-Protection: 1; mode=block` deprecado | Cambiado a `X-XSS-Protection: 0` |
| V-19 | `SafeUrlPipe` ya correcto — sin cambios | Allowlist restrictiva + `bypassSecurityTrustUrl` solo tras validación |
| V-20 | TypeORM exception filter ya filtra `detail` en producción | Stack traces ocultos automáticamente por NestJS en producción |

**Nuevos archivos de seguridad:**

| Archivo | Descripción |
|---------|-------------|
| `csrf.middleware.ts` | Doble submit cookie — genera cookie `csrf_token`, valida contra header `x-csrf-token` con `timingSafeEqual` + log de seguridad SIEM |
| `mfa.service.ts` | TOTP MFA — generar secreto, verificar código (ventana ±30s), activar/desactivar; **obligatorio para admins** |
| `strong-password.ts` | Decorador `@IsStrongPassword()` — validación custom de complejidad de contraseña |
| `user-aware-throttler.guard.ts` | Rate limiting por `userId` (autenticados) o IP (anónimos) con evento SIEM al exceder |
| `safe-html.pipe.ts` | Sanitización de HTML dinámico via `DomSanitizer.sanitize()` en `[innerHTML]` |
| `safe-url.pipe.ts` | Validación de URLs con allowlist + conversión `data:` URI → blob URL (sin `data:` en CSP) |

**Vulnerabilidades corregidas (Sept 2026 — Hardening de producción):**

| # | Vulnerabilidad | Riesgo | Corrección |
|---|---------------|--------|------------|
| B2 | CSP permitía `data:` en `img-src` | XSS vía SVG con JavaScript embebido | Removido `data:` de `img-src` en CSP (backend + nginx); `SafeUrlPipe` convierte `data:image/` URIs a blob URLs |
| B3 | Cookies JWT sin endurecimiento consistente | Robo de token vía XSS | `cookie.util.ts` ya usa `httpOnly: true` + `secure: isProduction` + `sameSite: 'strict'` consistentemente — verificado |
| B4 | Sin sanitización de salida en `[innerHTML]` | XSS almacenado si datos del servidor contienen HTML/JS | Creado `SafeHtmlPipe` con `DomSanitizer.sanitize()` aplicado en `product-detail` y `forgot-password` |
| R1 | DTOs de pago sin documentación PCI DSS de tokenización | Incumplimiento auditoría PCI DSS | Documentado en `crear-pago.dto.ts` y `webhook-pago.dto.ts` que el backend nunca recibe datos de tarjeta (SAQ A) |
| R2 | MFA opcional para admins | Incumplimiento PCI DSS Req. 8.3 | Login bloqueado para `rol === 'admin'` sin MFA habilitado + evento SIEM `AUTH_MFA_REQUIRED` |
| R3 | Sin rotación de JWT secrets sin downtime | Clave comprometida requiere restart inmediato | `jwt.strategy.ts` usa `secretOrKeyProvider` con `JWT_SECRET_PREVIOUS`; `auth.service.ts` soporta `JWT_REFRESH_SECRET_PREVIOUS` |
| R4 | Eventos de seguridad sin logging centralizado | Detección tardía de ataques | `JsonLoggerService.security()` emite 11 tipos de eventos SIEM estructurados (login fail, CSRF rejected, rate limit, etc.) |
| R5 | Rate limiting solo por IP | Evasión con IP rotativa | `UserAwareThrottlerGuard` limita por `userId` para autenticados, por IP para anónimos |
| R6 | CI sin SAST | Vulnerabilidades de código no detectadas | Añadido job `sast` con Semgrep (OWASP Top 10, XSS, injection, JWT rules) en paralelo con lint |
| R7 | Sin estrategia de backup/DR documentada | Pérdida de datos en desastre | Documentado en `docs/operacion/SECURITY.md`: backup PostgreSQL/Odoo/Redis, RTO <4h, RPO <24h, failover procedure |
| R8 | TLS en backend no documentado | Configuración incorrecta en producción | Documentado en `docs/operacion/SECURITY.md`: TLS termina en reverse proxy, backend en HTTP interno, HSTS verificado |

**Checklist de seguridad:**

| # | Control | Estado |
|---|---------|--------|
| 1 | HTTPS con certificados válidos + HSTS preload | ✅ |
| 2 | CSP con nonce (sin unsafe-inline, sin `data:` en img-src) | ✅ |
| 3 | Tokens anti-CSRF (doble submit cookie) | ✅ |
| 4 | Consultas parametrizadas (TypeORM) | ✅ |
| 5 | MFA/TOTP **obligatorio** para cuentas admin (PCI DSS Req. 8.3) | ✅ |
| 6 | Cifrado datos en reposo (bcrypt) y tránsito (HTTPS + httpOnly cookies) | ✅ |
| 7 | Rate limiting por userId/IP + específico en auth y pagos | ✅ |
| 8 | Monitoreo y auditoría (AuditInterceptor + Outbox + SIEM events) | ✅ |
| 9 | JWT verificación de firma (verifyAsync, no decode) + rotación sin downtime | ✅ |
| 10 | Control de acceso por ownership (x-user-id) | ✅ |
| 11 | Validación estricta de input (forbidNonWhitelisted) | ✅ |
| 12 | Política de contraseñas robusta (8+ chars, mayús, mínus, número, especial) | ✅ |
| 13 | Webhook signature forwarding | ✅ |
| 14 | Contenedores Docker no-root | ✅ |
| 15 | Fail-fast en secrets faltantes | ✅ |
| 16 | PCI DSS tokenización documentada (SAQ A) | ✅ |
| 17 | Output sanitización (SafeHtmlPipe + SafeUrlPipe) | ✅ |
| 18 | SAST en CI (Semgrep) | ✅ |
| 19 | Backup/DR documentado (RTO <4h, RPO <24h) | ✅ |
| 20 | TLS termination documentado (reverse proxy + HSTS) | ✅ |
| 21 | DAST en CI (OWASP ZAP) | ✅ |
| 22 | Plan de Respuesta a Incidentes (PCI DSS Req. 12.10) | ✅ |
| 23 | PCI DSS SAQ A documentado formalmente | ✅ |
| 24 | Nginx HTTPS con TLS 1.2/1.3 | ✅ |
| 25 | Specs sincronizados con código de producción (OutboxService, MFA) | ✅ |

#### Proxy HTTP a microservicios

El gateway reenvía las peticiones del frontend a cada microservicio mediante **proxy HTTP** (axios):

| Ruta en Gateway | Destino | Descripción |
|-----------------|---------|-------------|
| `/api/v1/products` | product-service:3001 | CRUD de productos |
| `/api/v1/products/sync-odoo` | product-service:3001 | Sincronizar productos con Odoo bajo demanda (admin) |
| `/api/v1/products/categories` | product-service:3001 | Categorías |
| `/api/v1/products/:id` | product-service:3001 | Detalle de producto |
| `/api/v1/exchange-rates` | product-service:3001 | Tasas de cambio |
| `/api/v1/reviews` | product-service:3001 | Reseñas de productos |
| `/api/v1/orders` | order-service:3002 | CRUD de órdenes |
| `/api/v1/orders/:id/pdf` | order-service:3002 | Descargar orden como HTML/PDF |
| `/api/v1/orders/:id/cancel` | order-service:3002 | Cancelar orden (admin, cambia estado a cancelled) |
| `/api/v1/orders/:id/history` | order-service:3002 | Historial de estados de la orden (`order_status_history`) |
| `/api/v1/orders/:id/ship` | order-service:3002 | Marcar como enviada con tracking, mensajería y costo (admin) |
| `/api/v1/orders/:id/deliver` | order-service:3002 | Marcar como entregada (admin) |
| `/api/v1/orders/:id/comprobantes` | order-service:3002 | Listar los comprobantes contables de la orden (admin) |
| `/api/v1/orders/:id/comprobantes/:comprobanteId/reintentar` | order-service:3002 | Reintentar la sincronización de un comprobante con Odoo (admin) |
| `/api/v1/contabilidad/resumen` | order-service:3002 | Resumen global de contabilidad: conteos por estado/tipo, cobertura de facturas y atascados (admin) |
| `/api/v1/contabilidad/comprobantes/:orderId/:comprobanteId/reintentar` | order-service:3002 | Reintentar un comprobante desde el panel (admin) |
| `/api/v1/tracking/:code` | order-service:3002 | Seguimiento público por número de guía (`@Public` — sin sesión; sólo estado y fechas) |
| `/api/v1/orders/export/csv` | order-service:3002 | Exportar órdenes a CSV — `tipo=ventas\|facturas\|todos` (admin) |
| `/api/v1/coupons` | order-service:3002 | CRUD + validación de cupones |
| `/api/v1/coupons/validate` | order-service:3002 | Validar cupón por código (`@Public()` — permite validación sin auth) |
| `/api/v1/coupons/apply` | order-service:3002 | Aplicar cupón (incrementa usos) |
| `/api/v1/payments/create` | payment-service:3003 | Crear pago |
| `/api/v1/payments/webhook` | payment-service:3003 | Webhook EnZona |
| `/api/v1/payments/mock-complete` | payment-service:3003 | Mock pago (solo admin, solo modo mock) |
| `/api/v1/payments/admin/list` | payment-service:3003 | Listar pagos (admin) |
| `/api/v1/payments/:id/refund` | payment-service:3003 | Reembolsar pago vía EnZona (admin) |
| `/api/v1/inventory` | inventory-service:3004 | Inventario |
| `/api/v1/inventory/validate-stock` | inventory-service:3004 | Validar stock antes de checkout |
| `/api/v1/inventory/sync` | inventory-service:3004 | Sincronizar inventario con Odoo (admin) |
| `/api/v1/inventory/retry-odoo` | inventory-service:3004 | Reintentar deducciones fallidas en Odoo (admin) |
| `/api/v1/inventory/low-stock` | inventory-service:3004 | Productos con stock bajo (stockDisponible < stockMinimo) |
| `/api/v1/inventory/export/csv` | inventory-service:3004 | Exportar inventario a CSV (admin) |
| `/api/v1/stats/revenue` | order-service:3002 | Ingresos y órdenes por día (últimos N días) |
| `/api/v1/stats/orders-by-status` | order-service:3002 | Conteo de órdenes agrupadas por estado |
| `/api/v1/stats/top-products` | order-service:3002 | Top productos más vendidos |
| `/api/v1/stats/top-categories` | order-service:3002 | Top categorías más vendidas |
| `/api/v1/stats/revenue-monthly` | order-service:3002 | Ingresos y órdenes por mes (últimos N meses) |
| `/api/v1/stats/summary` | order-service:3002 | KPIs del dashboard (hoy, mes en curso, mes anterior) |
| `/api/v1/stats/funnel` | order-service:3002 | Embudo de conversión (visitas → carrito → checkout → compra) |
| `/api/v1/stats/event` | order-service:3002 | Registrar evento del embudo de conversión (POST) |
| `/api/v1/stats/ticket-average` | order-service:3002 | Ticket promedio por día (últimos N días) |
| `/api/v1/stats/sales-by-locality` | order-service:3002 | Ventas por localidad |
| `/api/v1/stats/sales-by-payment-method` | order-service:3002 | Ventas por método de pago |
| `/api/v1/stats/shipping` | order-service:3002 | Métricas de envío y entrega: en tránsito, entregados, mediana de entrega, backlog >48 h, mezcla por tipo y desglose por localidad |
| `/api/v1/analytics/comparison` | order-service:3002 | Comparativas de ventas: actual vs período anterior vs mismo período del año anterior, series y desglose por localidad/método/categoría/producto + margen |
| `/api/v1/analytics/customers` | order-service:3002 | Retención y recompra: nuevos vs recurrentes, cohortes mensuales, top clientes (LTV) y clientes en riesgo (admin) |
| `/api/v1/analytics/coupons` | order-service:3002 | Uso de cupones y descuentos, ticket con/sin cupón y rendimiento por código (admin) |
| `/api/v1/analytics/payments` | order-service:3002 | Pagos por método y estado, reembolsos, confirmación media y QR estático (admin) |
| `/api/v1/analytics/stock` | order-service:3002 | Rotación, cobertura en días, valor a precio/coste, productos sin ventas y margen por producto (admin) |
| `/api/v1/analytics/insights` | order-service:3002 | Insights automáticos (caída de ventas/categoría, ruptura de stock, fallo de pagos, clientes en riesgo) (admin) |
| `/api/v1/analytics/snapshots` | order-service:3002 | `POST` guardar foto de KPIs, `GET` listar, `GET/:id` y `DELETE/:id` (admin/gestor) |
| `/api/v1/admin/audit` | audit-service | Auditoría (admin) |
| `/api/v1/admin/users` | gateway:3000 | Gestión usuarios (admin) |
| `/api/v1/admin/users/kpi` | gateway:3000 | KPIs de clientes — total, altas del mes y del mes anterior (admin) |
| `/api/v1/admin/users/export` | gateway:3000 | Exportar clientes a CSV (admin) |
| `/api/v1/configuracion` | gateway:3000 | Configuración de la tienda — `GET`/`PATCH` + activar/desactivar métodos de pago (admin) |

**Implementación**: `HttpProxyService` + `HttpClient` (axios) → Controllers proxy por dominio

#### Health checks y seguridad

> 📄 Documentación completa de seguridad: [`docs/operacion/SECURITY.md`](../../docs/operacion/SECURITY.md) — PCI DSS tokenización, MFA obligatorio, rotación JWT, eventos SIEM, backups/DR, TLS termination.

- `GET /health` — liveness
- `GET /health/readiness` — readiness (verifica Redis, DB, Odoo)
- `AuditInterceptor` global (registra login, registro, órdenes, pagos)
- `SecurityHeadersMiddleware` (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy)
- `AppThrottlerModule` (3 req/s, 100 req/min) + `@Throttle` específico en auth (5 req/min login/register, 10 req/min refresh)
- `Swagger UI` en `/docs` con BearerAuth — **deshabilitado en producción** salvo `SWAGGER_ENABLED=true`
- **Cookies httpOnly** para JWT (access_token + refresh_token) — el frontend nunca maneja tokens directamente
- **CORS obligatorio en producción** — la app no arranca si `CORS_ORIGINS` no está configurado
- **mock-complete protegido** — requiere rol admin en gateway + bloqueado en producción en payment-service
- **Contenedores no-root** — `user: "1000:1000"` en todos los servicios de docker-compose
- **SEED_USER_PASSWORD obligatorio** — sin default, la app falla si no se configura

### Microservicios

#### product-service (puerto 3001)

- ✅ CRUD con **CQRS** (CommandBus/QueryBus)
- ✅ **Odoo Sync** via cron cada 5 min (batch upsert desde `stock.quant` + `description_sale` + atributos de producto)
- ✅ **Especificaciones desde Odoo**: `obtenerAtributosProducto()` consulta `product.template.attribute.line` y mapea atributos/valores a `especificaciones` (jsonb) por producto
- ✅ **Endpoint sync manual**: `POST /products/sync-odoo` para sincronización bajo demanda (admin)
- ✅ **Redis caching** con TTL (2-5 min, invalidación en escritura)
- ✅ **Exchange rates** (CUP/MLC/USD con conversión cruzada vía CUP)
- ✅ **Reviews** con CRUD y cálculo automático de promedio
- ✅ **Soft delete** (activo=false)
- ✅ **Optimistic concurrency** (version column)
- ✅ **Migraciones** TypeORM (odoo_id, unique constraint, currency, etiqueta)
- ✅ **Tests unitarios** (controller, service, review, exchange-rate)

**Entidades**: `Product` (odoo_id unique, etiqueta, currency, especificaciones jsonb, imagenes simple-array), `ExchangeRate`, `Review`

#### order-service (puerto 3002)

- ✅ CRUD con **CQRS** + **Saga Pattern**
- ✅ **Saga orquestación**: `PagoCompletado` → paid, `PagoFallido` → cancelled, `InventarioReservado` → confirmed/cancelled
- ✅ **Event bridge**: Redis Streams → EventBus interno
- ✅ **`order.paid` publicado**: `ActualizarEstadoHandler` publica `ORDER_PAID` vía Outbox cuando la orden pasa a `paid` (y `ORDER_CANCELLED` cuando pasa a `cancelled`)
- ✅ **Odoo order sync**: Órdenes pagadas → Odoo `sale.order` con líneas y confirmación automática
- ✅ **Transacciones atómicas** (QueryRunner para order+items)
- ✅ **Máquina de estados completa**: `draft` → `confirmed` → `pending_verification` → `paid` → `shipped` → `delivered`, más `cancelled` y `refunded`
- ✅ **Ciclo logístico**: `POST /orders/:id/ship` (tracking, mensajería, costo de envío → `shipped_at`) y `POST /orders/:id/deliver` (`delivered_at`); `GET /orders/:id/history` devuelve el historial de transiciones (`order_status_history`) con responsable y fecha. Invariante del envío: `PATCH /orders/:id/status` delega en `enviarOrden` cuando pide `shipped` sin `shipped_at` (genera guía/URL/fecha y publica `order.shipped`), y el panel ya no ofrece "Enviada" en el desplegable — guía al formulario de Logística/Envío
- ✅ **Guía y seguimiento propios (sin courier)**: si el admin no escribe un número de guía, `enviarOrden` genera uno con la secuencia `order_tracking_seq` (`SP-2026-000123`) y construye `tracking_url` como `${FRONTEND_URL}/rastreo/<guía>`. `GET /api/v1/tracking/:code` es público (sin JWT, sólo estado y fechas) y el frontend expone `/rastreo/:codigo`. Migración: `1785910200000-AddTrackingSequence` (secuencia e índice único en `tracking_number`; `tracking_url` ya la crea `AddTrackingUrlToOrders1785910000000`)
- ✅ **Documentos (papeles) de la orden — subida y generación automática**: `POST/GET/DELETE /orders/:id/documents` (+ `GET .../download`) permiten al admin adjuntar PDF/imágenes (máx. 5 MB) de tipo `lista_empaque`, `factura`, `manifiesto`, `comprobante_entrega` u `otro`; además `POST /orders/:id/documents/generar` genera automáticamente con los datos de la orden (artículos, dirección, guía) los 4 tipos como HTML imprimible listo para firmar (la factura reutiliza el recibo de `OrderPdfService`), guardándolo en `order_documents` con mime `text/html`. El cliente puede listar y descargar los documentos de sus propias órdenes
- ✅ **Exportación CSV**: `GET /orders/export/csv?tipo=ventas|facturas|todos` (admin) genera CSV con BOM para Excel
- ✅ **Outbox pattern** para publicación confiable de eventos
- ✅ **Cupones y descuentos**: Entidad `Coupon` con validación server-side, límite de usos, fechas de validez, monto mínimo, envío gratis
- ✅ **Descuento en órdenes**: `couponCode`, `discountPercent`, `discountAmount`, `freeShipping`, `subtotal` persistidos en `Order`
- ✅ **StatsController** (11 endpoints): `GET /stats/revenue` (ingresos/órdenes por día), `/stats/revenue-monthly` (por mes, N meses), `/stats/summary` (KPIs hoy/mes/mes anterior), `/stats/funnel` (embudo visitas→carrito→checkout→compra), `/stats/orders-by-status`, `/stats/top-products`, `/stats/top-categories`, `/stats/ticket-average`, `/stats/sales-by-locality`, `/stats/sales-by-payment-method`, `/stats/shipping` (en tránsito, entregados, mediana de entrega, backlog >48 h, mezcla por tipo y por localidad) — alimentan el dashboard admin; `POST /stats/event` (`RegistrarEventoFunnelDto`) registra eventos del embudo en `funnel_events`

**Entidades**: `Order` (status, currency, direccion_envio jsonb, coupon_code, discount_percent, discount_amount, free_shipping, subtotal, tracking_number, carrier, shipping_cost, shipped_at, delivered_at, version), `OrderItem`, `Coupon` (code unique, discount_percent, usage_limit, valid_from/until, min_order_amount, free_shipping), `CouponUsage`, `OrderStatusHistory` (order_id, from_status, to_status, user_id, user_name, timestamp)

#### payment-service (puerto 3003)

- ✅ **EnZona** (real + mock mode con `ENZONA_MOCK=true`)
- ✅ **Transfermóvil** (real + mock mode con `TRANSFERMOVIL_MOCK=true`, redirect automático + webhook)
- ✅ **Circuit Breaker** con `opossum` (EnZona + Odoo) — 16 circuit breakers con 6 eventos cada uno (open/close/half-open/success/failure/fallback)
- ✅ **Idempotencia** con `IdempotencyInterceptor` (Redis-backed)
- ✅ **Odoo sync**: crea `payment.transaction` con resolución dinámica de IDs (provider, partner, currency, payment_method)
- ✅ **Webhook processing** con validación HMAC
- ✅ **Payment polling** con seguimiento de eventos webhook
- ✅ **Outbox** publica `payment.created`, `payment.completed` (con items), `payment.failed`
- ✅ **Pago por QR** vía QRAPI de EnZona (`POST /qr/v1.0.0/qr/merchant`)
- ✅ **Pago con QR estático del comercio** (Payment API `/payments/vendor/code`, **sin QRAPI**): QR único reutilizable con monto libre, cacheado 24 h en Redis; correlación del webhook por **monto + moneda + ventana (60 min)** con claim atómico; los pagos sin coincidencia única van a la bandeja `static_qr_payments`; cron cada 5 min que reconcilia contra `GET /payments` si el webhook no llega; panel admin en `/admin/qr-estatico`
- ✅ **Bandeja de conciliación del QR estático**: asignar un pago recibido a una orden (con opción de forzar si el monto difiere) o ignorarlo, reutilizando `PaymentVerificationService.finalizar()` (Odoo + Outbox + WebSocket + saga)
- ✅ **Reconciliación del QR estático**: `GET /payments` (códigos 1504/1505) por monto + ventana, excluyendo transacciones ya usadas o ignoradas; el QR estático se excluye del auto-fallido a los 60 min
- ✅ **WebSocket** (`PaymentsGateway`) para notificación en tiempo real al frontend cuando el pago se completa
- ✅ **Doble verificación** en webhook: consulta estado real en Enzona antes de actualizar la BD
- ✅ **QR con expiración** (10 min) + countdown visual + botón regenerar
- ✅ **Descuento real de cupones**: El `discountAmount` del cupón se pasa al payload EnZona (antes era hardcodeado `0.01`)
- ✅ **Protección contra race conditions**: transiciones de estado atómicas en webhooks (UPDATE condicional), lock distribuido `SET NX` en idempotencia y manejo de colisiones UNIQUE (23505) en la creación de pagos (ver [Race Conditions](#-race-conditions-en-payment-service))
- ✅ **EnZona Two-Step Flow correcto**: después de crear el pago (POST), se hace `GET /payment/v1.0.0/payments/{transactionID}` para verificar `status_code === 1116` (confirmado), y luego `POST /payment/v1.0.0/payments/{transactionID}/complete` para completar. **No** se usa `PUT /confirm/{id}` (no existe ese endpoint en EnZona para web). Códigos `1120/1121` reintentan; `5001/900900/4065` quedan en `pending_verification` y se revisan cada hora.
- ✅ **Reembolsos (refund)**: `PaymentService.refund(paymentId)` solicita el reembolso a EnZona (`POST /payments/{id}/refund` vía circuit breaker `cb.refund`) y marca el pago como `refunded` de forma **atómica** (UPDATE condicional, protección contra dobles reembolsos), publicando `payment.refunded` por Outbox. Endpoints admin: `GET /payments/admin/list` y `POST /payments/:id/refund`, reenviados por el gateway
- ✅ **Estados terminales**: `completed`, `failed`, `refunded` — los webhooks tardíos no revierten un estado terminal

**Entidades**: `Payment` (idempotency_key unique, enzona_transaction_id, qr_code, verification_reference, user_id, sender_phone), `WebhookEvent`, `StaticQrPayment` (`static_qr_payments`: bandeja de conciliación del QR estático)

#### inventory-service (puerto 3004)

- ✅ **Reserva atómica** con SQL UPDATE condicional (previene TOCTOU)
- ✅ **Deducción de stock** local + Odoo vía `stock.picking` (confirm → assign → validate)
- ✅ **Liberación de stock** en `payment.failed` / `order.cancelled`
- ✅ **Odoo sync cron** cada 5 min desde `stock.quant`
- ✅ **Retry queue** para deducciones fallidas en Odoo (máx. 5 intentos)
- ✅ **Payment-retry DLQ**: si no hay items en `payment.completed`, encola reintento (cron cada 3 min, máx. 5 intentos)
- ✅ **DLQ persistente**: tabla `dlq_mensaje` en PostgreSQL para mensajes fallidos tras agotar reintentos (con tipo, origen, payload, error, estado)
- ✅ **Validación de stock en checkout**: `POST /inventory/validate-stock` recibe `[{productId, quantity}]` y retorna disponibilidad real contra BD
- ✅ **Redis dedup** para procesamiento de eventos
- ✅ **Circuit breaker** para Odoo y HTTP
- ✅ **Low-stock endpoint**: `GET /inventory/low-stock` retorna productos donde `stockDisponible < stockMinimo` (alimentan alertas del dashboard admin)
- ✅ **Exportación CSV**: `GET /inventory/export/csv` (admin) descarga el inventario completo en CSV

**Entidades**: `InventoryItem` (stock_disponible, stock_reservado, stock_minimo), `StockReservation` (order_id, product_id, quantity, status), `DlqMensaje` (tipo, origen, order_id, product_id, payload, error, intentos, estado)

#### notification-service (puerto 3005)

- ✅ **Multi-canal**: Email (SMTP + Gmail API), push, SMS, in-app
- ✅ **Dual email provider**: SMTP (Nodemailer) o Gmail API (REST/OAuth 2.0), seleccionable vía `SMTP_PROVIDER`
- ✅ **SMTP mejorado**: STARTTLS automático en puerto 587, SSL/TLS en 465, `SMTP_SECURE` explícito, verificación de conexión al arrancar
- ✅ **Gmail API provider**: Envío via REST (`/gmail/v1/users/me/messages/send`) con OAuth 2.0 refresh token, sin dependencias externas (usa `https` nativo)
- ✅ **Fallback automático**: Si `SMTP_PROVIDER=gmail-api` pero faltan credenciales, revierte a SMTP
- ✅ **Redis Stream subscriptions**: `payment.completed`, `order.paid`, `inventory.failed`, `user.registered`, `user.invited` (email de invitación al panel con enlace `/invitacion?token=...`, dedupKey `user_invited:{userId}:{token}`)
- ✅ **Queue processing** via cron cada 30s
- ✅ **Dead Letter Queue** con reintento (máx. 5 intentos) y auto-limpieza (30 días)
- ✅ **Cleanup cron** elimina notificaciones enviadas >7 días
- ✅ **Dedup** por `dedupKey`

**Entidades**: `Notification` (UUID, tipo enum, status enum, destinatario, intentos, dedupKey)

### Librerías Compartidas

| Librería | Alias | Descripción |
|----------|-------|-------------|
| EnzonaService | `@project/enzona-sdk` | `crearPago()`, `crearPagoQR()`, `obtenerQRComercio()` (QR estático), `obtenerEstadoPago()`, `validarFirma()` + retry automático + token single-flight + MockService auto-selección |
| OdooService | `@project/odoo-client` | JSON-RPC: `create()`, `searchRead()`, `update()`, `delete()`, `read()` + single-flight auth |
| RedisService | `@project/redis` | Pub/sub, Streams (XREADGROUP), cache con TTL, circuit breaker (get/set/xadd/publish/del), SCAN-based keys(), `setNx()` (lock distribuido atómico SET NX EX) + `EventChannels` (registro central de los 14 canales de eventos en `channels.ts`) |
| OutboxService | `@project/outbox` | Persistencia en PostgreSQL, polling con guardia de concurrencia, ORDER BY, `guardarTransaccional(qr, canal, payload)` (misma transacción que el negocio), DLQ operable (`obtenerDeadLettered()`, `reintentarDeadLettered(id)`, `onDLQ(cb)`), UUID v4 |
| DbLib | `@project/db` | `createTypeOrmConfig` (connection pooling: poolSize, connectionTimeout, idleTimeout, acquireTimeout — configurable vía env), `TypeOrmExceptionFilter` |
| HealthModule | `@project/health` | Indicadores Redis, Database, Odoo |
| ObservabilityModule | `@project/observability` | Correlation ID, OpenTelemetry tracing/metrics (`metricReaders` plural), JsonLogger con trace ID + serialización de Errors, **Prometheus /metrics endpoint** (prom-client) |
| EnvValidatorService | `@project/env-validator` | Validación de variables de entorno al inicio (`OnModuleInit`), requeridas por servicio — fail-fast si faltan vars críticas |
| AppModules | `@project/app-modules` | Wrapper modules (proxy, users, seed) |

### Patrones Avanzados Implementados

#### 🔄 CQRS (Command Query Responsibility Segregation)

Separación de comandos (escritura) y consultas (lectura) usando `@nestjs/cqrs`:

**product-service:**
| Comandos | Consultas |
|----------|-----------|
| `CrearProductoCommand` | `ListarProductosQuery` |
| `ActualizarProductoCommand` | `ObtenerProductoQuery` |
| `EliminarProductoCommand` | |

**order-service:**
| Comandos | Consultas |
|----------|-----------|
| `CrearOrdenCommand` | `ListarOrdenesQuery` |
| `ActualizarEstadoCommand` | `ObtenerOrdenQuery` |

#### 🎭 Saga Pattern

Orquestación de transacciones distribuidas en `order-service` mediante `OrdenSaga`:

```
PagoCompletadoEvent     → draft → paid + publica order.paid vía Outbox
PagoFallidoEvent        → → cancelled + publica order.cancelled vía Outbox
InventarioReservadoEvent (éxito)  → → confirmed
InventarioReservadoEvent (fallo)  → → cancelled
OrdenCanceladaEvent     → compensating actions + Outbox
```

Eventos de dominio: `OrdenCreadaEvent`, `InventarioReservadoEvent`, `PagoCompletadoEvent`, `PagoFallidoEvent`, `OrdenConfirmadaEvent`, `OrdenCanceladaEvent`

#### 📤 Outbox Pattern

> Decisión y consecuencias: [ADR-001](../../docs/decisiones/ADR-001-outbox-transaccional.md) · Operación de la DLQ: [`REINTENTOS_Y_DLQ.md`](../../docs/operacion/REINTENTOS_Y_DLQ.md).

Librería `@project/outbox` que garantiza la entrega eventual de eventos a Redis Streams:

1. Al producir un evento → se guarda en la tabla `outbox_mensaje` (PostgreSQL, UUID v4)
2. Un proceso de polling (cada 5s) lee los mensajes pendientes **ordenados por `creadoEn` ASC** (garantiza orden de publicación)
3. Intenta publicar en Redis; si `xadd` retorna `null` (circuit breaker fallback) → NO marca como publicado, incrementa intentos
4. Al tener éxito → marca como publicado
5. Si excede 5 intentos → Dead Letter Queue (`deadLettered=true`)
6. Auto-limpieza de mensajes publicados con más de 1 hora
7. **Guardia de concurrencia**: `setTimeout` recursivo + flag `isProcessing` evita solapamiento entre ciclos de polling
8. **`guardarTransaccional(qr, canal, payload)`**: persiste el mensaje en la misma transacción (QueryRunner compartido) que el cambio de negocio — el evento solo queda registrado si la operación se confirmó (all-or-nothing)
9. **DLQ operable**: `obtenerDeadLettered()` lista los mensajes agotados, `reintentarDeadLettered(id)` resetea intentos y los vuelve a encolar, y `onDLQ(cb)` notifica cada vez que un mensaje cae a la DLQ (`OutboxDLQEvent`) para alertas

Usado por `order-service`, `payment-service`, `inventory-service` y el gateway (`auth.service.ts` — `user.registered`, `user.invited`) para publicar eventos; `notification-service` registra la entidad en su DataSource.

#### ⚡ Circuit Breaker

`CircuitBreakerService` en payment-service e inventory-service que envuelve las llamadas externas con `opossum`:

| Configuración | Valor |
|----------------|-------|
| Timeout por petición | 30 segundos |
| Error threshold | 60% |
| Reset timeout | 60 segundos |

**Circuit breakers en payment-service:**
| Nombre | Fallback |
|--------|----------|
| `EnzonaCrearPago` | Retorna `{ error: true, mensaje: '...no disponible...' }` |
| `EnzonaCrearPagoQR` | Retorna `{ error: true, mensaje: '...QR no disponible...' }` |
| `EnzonaObtenerEstado` | Retorna `null` |
| `EnzonaValidarFirma` | Retorna `false` |
| `OdooCreateRecord` | Retorna `null` |
| `OdooSearchRead` | Retorna `[]` |
| `OdooUpdateRecord` | No-op |

**Circuit breakers en RedisService (`@project/redis`):**
| Nombre | Fallback |
|--------|----------|
| `RedisGet` | Retorna `null` |
| `RedisSet` | Silencioso |
| `RedisXadd` | Retorna `null` |
| `RedisPublish` | Silencioso |
| `RedisDel` | Silencioso |

#### 🔑 Idempotencia

`IdempotencyInterceptor` registrado globalmente en payment-service:

1. Lee el header `X-Idempotency-Key` de la petición
2. Si la key ya existe en Redis → retorna la respuesta anterior sin ejecutar el handler
3. Si no existe → adquiere un **lock atómico** con `SET key val EX 60 NX` (`RedisService.setNx()`) y ejecuta el handler
4. La respuesta se cachea con TTL de 24 horas; si el handler falla, el lock se libera para permitir un reintento limpio
5. Si otra instancia tiene el lock → espera (reintentos de 500 ms) hasta que aparezca la respuesta cacheada; si no aparece, retorna **409 Conflict** en vez de procesar dos veces
6. Sin key → ejecuta normalmente (sin protección de idempotencia)

> **Nota**: El lock usa `SET ... NX` (operación atómica de Redis). El patrón anterior `GET` + `SET` no era atómico y permitía que dos requests concurrentes con la misma key se procesaran ambos (riesgo de doble cobro).

#### 🛡️ Race Conditions en payment-service

Protecciones implementadas contra Race Conditions (25/08/2026):

| Riesgo | Protección |
|--------|-----------|
| Webhooks duplicados/reintentos de EnZona publicaban `payment.completed` varias veces → **doble deducción de stock** | Transición de estado atómica: `UPDATE payments SET status=... WHERE id=:id AND status NOT IN ('completed','failed','refunded')`. El evento Outbox solo se publica si `affected > 0`; los duplicados se registran en `webhook_events` con status `'duplicate'` |
| Webhook para transacción sin pago local publicaba evento igualmente | Ya no se publica evento si el pago no existe en BD (se registra con `errorMessage: 'Pago no encontrado en base de datos'`) |
| Requests concurrentes con la misma `X-Idempotency-Key` creaban dos pagos | Lock distribuido atómico `SET NX EX` (ver Idempotencia) + restricción UNIQUE en `idempotency_key` |
| Dos INSERT concurrentes con la misma `idempotencyKey` (ambos pasan el pre-check) | `guardarPagoConIdempotencia()` captura el error PostgreSQL **23505** (unique_violation) y retorna el pago existente en lugar de fallar con 500 |
| Polling (`verificarPagosPendientes`) y webhook detectaban el mismo cambio de estado y publicaban ambos | El polling usa el mismo UPDATE condicional y solo publica si ganó la transición (`affected > 0`) |

> **Regla**: en estos flujos no se debe reintroducir el patrón read-modify-write con `save()`; todo cambio de estado de un pago debe pasar por el UPDATE condicional con filtro de estados terminales.

---

## 🗃️ Entidades de Base de Datos

| Entidad | Tabla | Servicio | Columnas clave |
|---------|-------|---------|----------------|
| `Product` | `products` | Product | id, odoo_id (unique), nombre, descripcion, precio, stock, imagen, categoria, etiqueta, calificacion, currency, especificaciones (jsonb), imagenes (simple-array) |
| `ExchangeRate` | `exchange_rates` | Product | from_currency, to_currency, rate (par único) |
| `Review` | `resenas` | Product | product_id, usuario_id, calificacion, comentario |
| `Order` | `orders` | Order | user_id, total, subtotal, currency, status, direccion_envio (jsonb), coupon_code, discount_percent, discount_amount, free_shipping |
| `OrderItem` | `order_items` | Order | order_id, product_id, price, quantity, currency |
| `Coupon` | `coupons` | Order | code (unique), discount_percent, description, active, usage_limit, used_count, valid_from, valid_until, min_order_amount, free_shipping |
| `ShippingZone` | `shipping_zones` | Gateway | nombre, provincias (simple-array), tarifa_fija, envio_gratis_desde, tarifa_por_kg, metodos_envio (simple-array), activo |
| `ShippingLocalidad` | `shipping_localidades` | Gateway | provincia, municipio, nombre (pueblo), tarifa_fija, activo — sobrescribe la tarifa de la zona cuando coinciden provincia + pueblo |
| `Payment` | `payments` | Payment | order_id, **user_id**, amount, method, status, idempotency_key (unique), enzona_transaction_id, qr_code, redirect_url, verification_reference, metadata (jsonb) |
| `WebhookEvent` | `webhook_events` | Payment | transaction_id, status (processed/failed/rejected_window/duplicate/dead_lettered), intentos |
| `InventoryItem` | `inventory_items` | Inventory | product_id (unique), stock_disponible, stock_reservado, stock_minimo |
| `StockReservation` | `stock_reservations` | Inventory | order_id, product_id, quantity, status (reserved/deducted/released) |
| `DlqMensaje` | `dlq_mensaje` | Inventory | tipo, origen, order_id, product_id, payload (jsonb), error, intentos, estado (pendiente/resuelto/ignorado) |
| `Notification` | `notifications` | Notification | UUID id, tipo, destinatario, status, intentos, dedupKey |
| `User` | `users` | Gateway | nombre, email (unique), password_hash, rol ('customer'), **email_verificado**, **activation_token** (unique), **activation_token_expires_at**, **reset_token** (unique), **reset_token_expires_at**, **mfa_enabled**, **totp_secret**, direcciones (jsonb) |
| `RevokedToken` | — | Auth | Token blacklist |
| `PermissionEntity` | `permissions` | Gateway | module + action (único), description, isSystem — clave derivada `modulo:accion` (38 permisos en 9 módulos) |
| `RoleEntity` | `roles`, `role_permissions` | Gateway | name (único), displayName, description, isSystem; N:M con `permissions` vía `role_permissions` (`role_id`, `permission_id`) — 4 roles del sistema: admin, gestor_tienda, editor_contenido, solo_lectura |
| `EventoAuditoriaEntity` | `evento_auditoria` | Audit | accion, recurso, usuario_id, ip, resultado |
| `OutboxMensajeEntity` | `outbox_mensaje` | Shared | canal, payload, publicado, deadLettered, intentos, ultimoError |

---

## 🔧 Variables de Entorno

### Seguridad de configuración

La aplicación sigue el principio de **fail-fast**: si una variable obligatoria falta en producción, el servicio **no arranca**. No existen fallbacks inseguros para secretos.

- **`EnvValidatorService`** (`@project/env-validator`) se registra como provider en los 6 servicios (gateway + 5 microservicios). Implementa `OnModuleInit` y lanza un error descriptivo si falta cualquier variable requerida según el `SERVICE_NAME`. Variables validadas por servicio:

| Servicio | Obligatorias en cualquier entorno | Añadidas en `NODE_ENV=production` |
|----------|-----------------------------------|-----------------------------------|
| `api-gateway` | `PORT`, `DB_HOST`, `DB_PASSWORD`, `REDIS_HOST`, `JWT_SECRET`, `JWT_REFRESH_SECRET` | `CORS_ORIGINS`, `PRODUCT_SERVICE_URL`, `ORDER_SERVICE_URL`, `PAYMENT_SERVICE_URL`, `INVENTORY_SERVICE_URL`, `NOTIFICATION_SERVICE_URL` |
| `product-service` | `PORT`, `DB_HOST`, `DB_PASSWORD`, `REDIS_HOST`, `ODOO_URL`, `ODOO_DB`, `ODOO_USER`, `ODOO_API_KEY` | `CORS_ORIGINS` |
| `order-service` | `PORT`, `DB_HOST`, `DB_PASSWORD`, `REDIS_HOST` | `CORS_ORIGINS` |
| `payment-service` | `PORT`, `DB_HOST`, `DB_PASSWORD`, `REDIS_HOST`, `ENZONA_MERCHANT_UUID` | `CORS_ORIGINS` (y `PAYMENT_WEBHOOK_URL` pública salvo mock de desarrollo) |
| `inventory-service` | `PORT`, `DB_HOST`, `DB_PASSWORD`, `REDIS_HOST`, `ODOO_URL`, `ODOO_DB`, `ODOO_USER`, `ODOO_API_KEY` | `CORS_ORIGINS`, `PRODUCT_SERVICE_URL`, `ORDER_SERVICE_URL` |
| `notification-service` | `PORT`, `DB_HOST`, `DB_PASSWORD`, `REDIS_HOST` | `CORS_ORIGINS` |

Además, las `*_SERVICE_URL` y cada origen de `CORS_ORIGINS` deben ser URLs absolutas `http(s)`; los valores en blanco cuentan como ausentes. `payment-service` exige además `CONSUMER_KEY` + `CONSUMER_SECRET` (o `ENZONA_USERNAME` + `ENZONA_PASSWORD`) y, si el QR estático está activo, `ENZONA_FUNDING_SOURCE_UUID`.

- **`AppConfigService`** usa `getOrThrow()` para todas las credenciales y secretos — lanza error descriptivo si faltan.
- **`RedisService`** falla en producción si `REDIS_PASSWORD` no está configurada.
- **`data-source.ts`** falla si `DB_PASSWORD` no está configurada.
- **`synchronize: false`** en todos los orígenes de datos — las tablas se crean exclusivamente mediante migraciones TypeORM.

### Variables obligatorias vs opcionales

| Variable | Obligatoria | Notas |
|----------|:-----------:|-------|
| `DB_HOST` | ✅ | Sin fallback en el validador — el servicio no arranca si falta |
| `REDIS_HOST` | ✅ | Sin fallback en el validador — el servicio no arranca si falta |
| `DB_PASSWORD` | ✅ | Sin fallback — la app no arranca si falta |
| `JWT_SECRET` | ✅ | Generar con `openssl rand -base64 64 \| tr -d '\n'` |
| `JWT_REFRESH_SECRET` | ✅ | Generar con `openssl rand -base64 64 \| tr -d '\n'` |
| `ODOO_USER` | ✅ | Usuario API de Odoo (login o email) |
| `ODOO_API_KEY` | ✅ | API key de Odoo — no la contraseña del usuario |
| `ENZONA_MERCHANT_UUID` | ✅ | UUID del comercio en EnZona |
| `CONSUMER_KEY` | ✅ | Consumer Key de EnZona (OAuth2 client_credentials) |
| `CONSUMER_SECRET` | ✅ | Consumer Secret de EnZona |
| `ENZONA_API_KEY` | ❌ | Alias heredado para `CONSUMER_KEY` |
| `ENZONA_SECRET` | ❌ | Alias heredado para `CONSUMER_SECRET` |
| `ENZONA_USERNAME` | ❌ | Alias heredado para autenticación legacy (grant_type=password) |
| `ENZONA_PASSWORD` | ❌ | Alias heredado para autenticación legacy (grant_type=password) |
| `REDIS_PASSWORD` | ✅ | Obligatoria en producción (dev permite vacía) |
| `SEED_USER_PASSWORD` | ✅ | Para crear usuario admin en seed (sin default) |
| `CORS_ORIGINS` | ✅ | Obligatorio en producción — la app no arranca si falta |
| `PRODUCT_SERVICE_URL`, `ORDER_SERVICE_URL`, `PAYMENT_SERVICE_URL`, `INVENTORY_SERVICE_URL`, `NOTIFICATION_SERVICE_URL` | ✅ | Obligatorias en producción para el gateway (`inventory-service` solo las de product/order); deben ser URLs absolutas |
| `BACKEND_URL` | ✅ | Obligatoria en SSR |

### Archivos de configuración

| Archivo | Propósito | ¿En git? |
|---------|-----------|:--------:|
| `.env` | Valores reales (secretos) | ❌ Excluido por `.gitignore` |
| `.env.example` | Referencia de variables necesarias (sin valores reales) | ✅ |

### .gitignore — Exclusiones de seguridad

```
.env
.env.*
!.env.example
*.pem
*.key
*.p12
*.pfx
*.jks
```

### Backend (por servicio)

Cada servicio lee `process.env.PORT` para su puerto. Variables adicionales:

```bash
# Gateway (.env)
PORT=3000
JWT_SECRET=              # ⚠️ Obligatoria — error si falta
JWT_REFRESH_SECRET=      # ⚠️ Obligatoria — error si falta
JWT_SECRET_PREVIOUS=     # Opcional — claves anteriores para rotación sin downtime
JWT_REFRESH_SECRET_PREVIOUS=  # Opcional — claves refresh anteriores para rotación
CORS_ORIGINS=http://localhost:4200  # ⚠️ Obligatorio en producción — error si falta
SWAGGER_ENABLED=true     # Solo en desarrollo; en producción omitir o setear a false

# product-service
PRODUCT_SERVICE_PORT=3001

# order-service
ORDER_SERVICE_PORT=3002

# payment-service
PAYMENT_SERVICE_PORT=3003
ENZONA_MOCK=true                    # true = pasarela simulada (no requiere credenciales ni red)
ENZONA_MERCHANT_UUID=    # ⚠️ Obligatoria — error si falta
ENZONA_API_KEY=          # Credenciales del SDK (fallback de CONSUMER_KEY)
ENZONA_SECRET=           # Credenciales del SDK (fallback de CONSUMER_SECRET)
CONSUMER_KEY=            # ⚠️ Obligatoria (o ENZONA_USERNAME/PASSWORD) — error si falta
CONSUMER_SECRET=         # ⚠️ Obligatoria (o ENZONA_USERNAME/PASSWORD) — error si falta
PAYMENT_WEBHOOK_URL=     # ⚠️ Obligatoria salvo ENZONA_MOCK=true — notify_url pública (no localhost)
ENZONA_BASE_URL=https://api.enzona.net   # sandbox: https://apisandbox.enzona.net
ENZONA_ENV=sandbox
# QR estático del comercio (Payment API, sin QRAPI) — desactivar con ENZONA_STATIC_QR_ENABLED=false
# Si está activo exige ENZONA_FUNDING_SOURCE_UUID; con false no se valida al arrancar
ENZONA_STATIC_QR_ENABLED=true
ENZONA_FUNDING_SOURCE_UUID=   # ⚠️ Obligatoria si el QR estático está activo (cuenta del comercio)
ENZONA_STATIC_QR_PATH=/payments/vendor/code
ENZONA_STATIC_QR_METHOD=GET   # GET (params) | POST (body)
ENZONA_STATIC_QR_VENDOR_ID=   # vendor_identity_code del comercio (ayuda a identificar el webhook)
ENZONA_STATIC_QR_PASSWORD=    # payment_password si EnZona lo exige
ENZONA_STATIC_QR_CURRENCY=CUP
ENZONA_STATIC_QR_DESCRIPTION=Venta por QR estático
ENZONA_STATIC_QR_WINDOW_MINUTES=60  # ventana para asociar el pago a una orden

# inventory-service
INVENTORY_SERVICE_PORT=3004

# notification-service
NOTIFICATION_SERVICE_PORT=3005

# Redis (compartido — conexiones separadas pub/sub)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=           # ⚠️ Obligatoria en producción — error si falta

# Odoo (compartido)
ODOO_URL=http://localhost:8069
ODOO_DB=production_db
ODOO_USER=                # ⚠️ Obligatoria — error si falta
ODOO_API_KEY=             # ⚠️ Obligatoria — error si falta
ODOO_LOCATION_NAME=WH/Stock
ODOO_CURRENCY_ID=
ODOO_PROVIDER_ID=
ODOO_PARTNER_ID=
ODOO_PAYMENT_METHOD_ID=

# PostgreSQL (compartido)
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=             # ⚠️ Obligatoria — sin fallback, error si falta
DB_NAME=ecommerce

# SMTP (notificaciones)
SMTP_PROVIDER=smtp                    # smtp | gmail-api
SMTP_HOST=smtp.gmail.com              # smtp.gmail.com para Gmail, smtp.office365.com para Outlook, etc.
SMTP_PORT=587                         # 587=STARTTLS, 465=SSL/TLS, 25=plain
SMTP_SECURE=                          # true=SSL/TLS(465), false=STARTTLS(587), vacío=auto por puerto
SMTP_USER=                            # Email completo (ej: usuario@gmail.com) — Gmail requiere App Password
SMTP_PASS=                            # App Password de 16 letras (sin espacios) — https://myaccount.google.com/apppasswords
SMTP_FROM=                            # Email del remitente (usualmente mismo que SMTP_USER)
SMTP_TLS=auto                         # auto|starttls|off — puerto 587 fuerza STARTTLS
SMTP_REJECT_UNAUTHORIZED=true

# Gmail API (solo si SMTP_PROVIDER=gmail-api)
GMAIL_CLIENT_ID=
GMAIL_CLIENT_SECRET=
GMAIL_REFRESH_TOKEN=

# Seed
SEED_USER_PASSWORD=      # ⚠️ Obligatoria para crear usuario admin

# Service URLs
PRODUCT_SERVICE_URL=http://localhost:3001
ORDER_SERVICE_URL=http://localhost:3002
PAYMENT_SERVICE_URL=http://localhost:3003

# Proxy (opcional)
HTTP_PROXY=
HTTPS_PROXY=

# SSR (producción)
BACKEND_URL=             # ⚠️ Obligatoria en SSR — sin fallback
```

### Frontend

```typescript
// src/environments/environment.ts
export const environment = {
  production: false,
  apiUrl: '/api',
};

// src/environments/environment.prod.ts
export const environment = {
  production: true,
  apiUrl: '/api',
};
```

> **Nota SSR**: En producción con SSR, la variable `BACKEND_URL` es obligatoria para el reverse-proxy. El servidor usa `http-proxy-middleware` v4 para reenviar `/api/*` al backend de forma segura: manejo de errores (502/504), cookies cross-origin (`cookieDomainRewrite`), timeouts (30s) y logging de errores 5xx. Si `BACKEND_URL` no está definida, se usa `http://localhost:3000` como fallback para desarrollo local.

---

## 🔭 Observabilidad

> 📄 Guía operativa completa (despliegue y verificación): [`docs/operacion/OBSERVABILIDAD.md`](../../docs/operacion/OBSERVABILIDAD.md) · Umbrales: [`docs/operacion/SLO.md`](../../docs/operacion/SLO.md).

### OpenTelemetry

Todos los servicios (gateway + 5 microservicios) tienen instrumentación OpenTelemetry integrada vía la librería `@project/observability`:

- **Tracing**: Auto-instrumentación de HTTP, Express, PostgreSQL (pg), ioredis, Axios
- **Métricas**: Exportadas vía OTLP HTTP al collector
- **Configuración**: Requiere `OTEL_ENABLED=true` explícito + `OTEL_EXPORTER_OTLP_ENDPOINT` con collector OTLP disponible
- **Deshabilitado por defecto**: si no hay collector OTLP corriendo, no activar para evitar errores `PeriodicExportingMetricReader: metrics export failed`

```typescript
// Importar al inicio de main.ts (ANTES de NestFactory.create):
import '@project/observability/otel-setup';
```

| Variable | Default | Descripción |
|----------|---------|-------------|
| `OTEL_ENABLED` | `false` (requiere `true` explícito) | Habilitar OpenTelemetry (requiere collector OTLP corriendo) |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://localhost:4318` | URL del OTel Collector |
| `OTEL_SERVICE_NAME` | `process.env.SERVICE_NAME` | Nombre del servicio en traces |

### Prometheus /metrics

Todos los servicios exponen un endpoint `GET /metrics` (fuera del prefijo `api/v1`) con métricas en formato Prometheus:

- **`http_requests_total`** (Counter): número total de requests por método, ruta y status code
- **`http_request_duration_seconds`** (Histogram): duración de requests en segundos con buckets de 10ms a 10s
- **Métricas por defecto de Node.js**: `process_resident_memory_bytes`, `nodejs_heap_size_used_bytes`, etc. (prefijo `ecommerce_`)

El `MetricsInterceptor` (registrado globalmente vía `APP_INTERCEPTOR`) instrumenta cada request automáticamente.

### Correlation ID

Cada request recibe un `X-Correlation-ID` automático:

1. `CorrelationIdMiddleware` genera un UUID v4 si no viene en el header
2. Se propaga via `AsyncLocalStorage` a toda la cadena de llamadas
3. Se expone como header de respuesta `X-Correlation-ID`
4. Permite rastrear un request a través de múltiples servicios

### Logging Estructurado

`JsonLoggerService` (en `@project/observability`) reemplaza el logger por defecto de NestJS con salida JSON enriquecida:

```json
{
  "timestamp": "2026-08-05T12:00:00.000Z",
  "nivel": "info",
  "servicio": "payment-service",
  "contexto": "PaymentService",
  "mensaje": "Pago creado",
  "correlationId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "traceId": "abcdef1234567890abcdef1234567890"
}
```

- **`correlationId`**: Inyectado automáticamente desde `AsyncLocalStorage`
- **`traceId`**: Extraído del contexto activo de OpenTelemetry
- **`servicio`**: Desde `SERVICE_NAME` o `OTEL_SERVICE_NAME`

### Stack de Monitoring (Staging/Producción)

Al levantar con `docker-compose.staging.yml` o `docker-compose.prod.yml`:

| Servicio | Puerto | Descripción |
|----------|--------|-------------|
| OTel Collector | 4317 (gRPC), 4318 (HTTP) | Recibe traces/métricas de los servicios |
| Prometheus | 9090 | Scraping de métricas desde OTel Collector |
| Grafana | 3001 | Dashboards de observabilidad |
| Alertmanager | 9093 | Gestión de alertas |

### Alertas configuradas

| Alerta | Condición | Severidad |
|--------|-----------|-----------|
| `ServiceDown` | `up == 0` por 1 min | Critical |
| `HighErrorRate` | >5% errores 5xx en 5 min | Warning |
| `HighMemoryUsage` | >400MB RSS en 5 min | Warning |
| `SlowResponses` | P95 latencia >2s en 5 min | Warning |

### Librería `@project/observability`

```
libs/observability/src/
├── correlation-id.middleware.ts  # Genera/propaga X-Correlation-ID
├── correlation-async-local.ts    # AsyncLocalStorage para correlation ID
├── observability.interceptor.ts  # Logging de request (método, URL, status, duración)
├── observability.module.ts       # NestJS module (registra MetricsController + MetricsInterceptor global)
├── json-logger.service.ts       # Logger JSON con correlation + trace ID
├── otel-setup.ts                 # OpenTelemetry SDK init (traces + metrics)
├── metrics.registry.ts           # Registro Prometheus (prom-client): Counter + Histogram + default metrics
├── metrics.controller.ts         # GET /metrics endpoint (excluido de api/v1)
├── metrics.interceptor.ts        # Instrumenta cada request con duración + contador por status code
└── index.ts                      # Barrel export
```

---

## 🚀 Estrategia de Deployment

### Ambientes separados

| Ambiente | Comando | Archivos |
|----------|---------|----------|
| Desarrollo | `docker-compose up -d` | `docker-compose.yml` |
| Staging | Ver abajo | `docker-compose.yml` + `docker-compose.staging.yml` |
| Producción | Ver abajo | `docker-compose.yml` + `docker-compose.prod.yml` |

```bash
# Staging (con monitoring stack)
docker compose -f docker-compose.yml -f docker-compose.staging.yml --env-file .env.staging up -d

# Producción
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env.production up -d
```

### Archivos de entorno

| Archivo | Ambiente | ¿En git? |
|---------|----------|:--------:|
| `.env.example` | Referencia | ✅ |
| `.env.staging` | Staging | ✅ (sin secrets reales) |
| `.env.production` | Producción | ✅ (sin secrets reales) |
| `.env` | Local/desarrollo | ❌ |

### Diferencias entre ambientes

| Característica | Desarrollo | Staging | Producción |
|----------------|-----------|---------|------------|
| Resource limits | Sin límite | 512M microservicios | 1G microservicios |
| OTEL_ENABLED | false | true | true |
| SWAGGER_ENABLED | false | false | Solo si se necesita explícitamente |
| ENZONA_ENV | sandbox | sandbox | production |
| Odoo | Contenedor local | Contenedor local | Instancia externa |
| Puertos expuestos | Todos | Todos | Solo gateway:3000 + frontend:80 |
| Monitoring stack | No | Sí (Prometheus + Grafana + Alertmanager) | Sí |
| restart | unless-stopped | unless-stopped | always |

### Kubernetes

Manifiestos K8s disponibles en `k8s/` para despliegue en orquestador:

```
k8s/
├── namespace.yaml                # Namespace ecommerce
├── configmap.yaml                # ConfigMap + Secret (non-sensitive + sensitive config)
├── gateway-deployment.yaml       # 2 réplicas, ClusterIP, probes
├── microservices-deployment.yaml # 5 servicios, 2 réplicas cada uno
├── frontend-deployment.yaml      # 2 réplicas, nginx
├── infrastructure.yaml           # PostgreSQL + Redis StatefulSets con PVCs
└── ingress.yaml                  # Ingress nginx: /api → gateway, / → frontend
```

```bash
# Aplicar todos los manifiestos
kubectl apply -f k8s/namespace.yaml
yarn k8s:secret --env-file .env.staging --dry-run   # valida las claves sin kubectl
yarn k8s:secret --env-file .env.staging             # crea/actualiza ecommerce-secrets
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/infrastructure.yaml
kubectl apply -f k8s/microservices-deployment.yaml
kubectl apply -f k8s/gateway-deployment.yaml
kubectl apply -f k8s/frontend-deployment.yaml
kubectl apply -f k8s/ingress.yaml
```

El procedimiento del Secret (claves, rotación y verificación) está en
[`docs/operacion/K8S_SECRET.md`](../../docs/operacion/K8S_SECRET.md).

---

## 🔄 CI/CD Pipeline

Pipeline completo en `.github/workflows/ci.yml`:

```mermaid
flowchart LR
  A[Dependency Audit] --> L[Lint]
  A --> SAST[SAST Semgrep]
  L --> T[Test]
  SAST --> T
  T --> E[E2E]
  E --> B[Build]
  B --> D[Docker Build 7 imágenes]
  D --> S[Security Scan Trivy]
  S --> DS[Deploy Staging]
  DS --> DAST[DAST ZAP Scan]
  S --> DP[Deploy Production]
```

### Jobs

| Job | Trigger | Descripción |
|-----|---------|-------------|
| **version** | Siempre | Calcula versión semántica desde git tags o `0.0.0-dev.{sha}` |
| **audit** | Siempre | `yarn audit --level high` (warning) + fail on CRITICAL vulnerabilities |
| **lint** | Después de audit | `nx run-many --target=lint --all` |
| **sast** | Después de audit | Semgrep SAST (OWASP Top 10, XSS, injection, JWT, express rules) + SARIF upload |
| **test** | Después de lint + sast | Unit tests con PostgreSQL + Redis service containers |
| **e2e** | Después de test | E2E tests con `yarn nx e2e ecommerce-backend-e2e` (~100 tests) |
| **build** | Después de e2e | `nx run-many --target=build --all --prod` |
| **docker** | Solo en `main` o release | Construye y pushea **7 imágenes** con version tag + latest |
| **security-scan** | Después de docker | Trivy scan (fail on CRITICAL) + SARIF upload |
| **deploy-staging** | Solo en `main` | SSH + docker compose pull/up en servidor staging |
| **dast** | Después de deploy-staging | OWASP ZAP Baseline Scan contra staging (dynamic security testing) |
| **deploy-production** | Solo en release | SSH + docker compose pull/up en servidor producción |

### 7 imágenes Docker

| Imagen | Dockerfile | Build Args |
|--------|-----------|------------|
| `gateway` | `backend/Dockerfile` | — |
| `product-service` | `backend/services/Dockerfile` | `SERVICE_NAME=product-service` |
| `order-service` | `backend/services/Dockerfile` | `SERVICE_NAME=order-service` |
| `payment-service` | `backend/services/Dockerfile` | `SERVICE_NAME=payment-service` |
| `inventory-service` | `backend/services/Dockerfile` | `SERVICE_NAME=inventory-service` |
| `notification-service` | `backend/services/Dockerfile` | `SERVICE_NAME=notification-service` |
| `frontend` | `frontend/Dockerfile` | — |

### Versionado semántico

- Si el commit tiene un tag `v*` → usa el tag (ej: `v1.2.3`)
- Si no → genera `0.0.0-dev.{short_sha}` (ej: `0.0.0-dev.544e4f6`)
- Todas las imágenes se taguean con **ambos**: `:latest` y `:{version}`

### Security Scanning

- **Dependencia audit**: `yarn audit` — falla si hay vulnerabilidades `CRITICAL`; muestra advertencias para `high`
- **SAST (Static Application Security Testing)**: Semgrep — analiza código fuente contra reglas OWASP Top 10, XSS, injection, JWT, express; SARIF subido a GitHub Security tab
- **Contenedor scan**: Trivy (`aquasecurity/trivy-action`) — falla si hay vulnerabilidades `CRITICAL`
- **Resultado**: SARIF subido a GitHub Security tab
- **DAST (Dynamic Application Security Testing)**: OWASP ZAP Baseline Scan contra staging post-deploy — ejecutado automáticamente en el pipeline CI/CD (job `dast`)

### Secrets requeridos en GitHub

| Secret | Descripción |
|--------|-------------|
| `STAGING_HOST` | Hostname del servidor staging |
| `STAGING_USER` | Usuario SSH para staging |
| `STAGING_SSH_KEY` | Clave privada SSH para staging |
| `PRODUCTION_HOST` | Hostname del servidor producción |
| `PRODUCTION_USER` | Usuario SSH para producción |
| `PRODUCTION_SSH_KEY` | Clave privada SSH para producción |
| `SEMGREP_APP_TOKEN` | Token de Semgrep para SAST (opcional, para dashboard) |

---

## 🐳 Docker Compose

✅ **Implementado** — archivo `docker-compose.yml` en la raíz del monorepo.

### Servicios incluidos

| Servicio | Puerto | Imagen | Descripción |
|----------|--------|--------|-------------|
| postgres | 5432 | postgres:15-alpine | Base de datos principal |
| redis | 6379 | redis:7-alpine | Cache + Streams (AOF persistente) |
| odoo | 8069 | odoo:18 | ERP Backend |
| product-service | 3001 | custom (Dockerfile) | CRUD de productos + Odoo sync + especificaciones |
| order-service | 3002 | custom (Dockerfile) | Gestión de órdenes + Saga |
| payment-service | 3003 | custom (Dockerfile) | Pagos EnZona + Transfermóvil |
| inventory-service | 3004 | custom (Dockerfile) | Inventario + Odoo stock |
| notification-service | 3005 | custom (Dockerfile) | Notificaciones multi-canal |
| gateway | 3000 | custom (Dockerfile) | API Gateway NestJS |
| frontend | 4200→8080 | custom (Dockerfile) | Angular + Nginx |
| backup | — | postgres:15-alpine | Backup automático cada 6h (pg_dump + Redis BGSAVE + Odoo zip) |

### Comandos

```bash
# Levantar todo el stack
docker-compose up -d

# Ver logs
docker-compose logs -f gateway
docker-compose logs -f payment-service

# Detener
docker-compose down

# Reconstruir
docker-compose up -d --build
```

### Backup y restauración

> 📄 Procedimiento y registro de restauración verificada: [`docs/operacion/BACKUP_RESTORE.md`](../../docs/operacion/BACKUP_RESTORE.md).

```bash
# Ejecutar backup manual (dentro del contenedor)
docker-compose exec backup sh -c "pg_dump ... | gzip > /backups/manual_$(date +%Y%m%d_%H%M%S).sql.gz"

# Ver backups disponibles
docker-compose exec backup ls -lh /backups/

# Copiar backup al host
docker cp ecommerce-backup:/backups/20260802/ ./local-backups/

# Restaurar PostgreSQL desde backup
gunzip -c local-backups/postgres_20260802_120000.sql.gz | \
  PGPASSWORD=$DB_PASSWORD psql -h localhost -U postgres -d ecommerce

# Ejecutar backup local (fuera de Docker)
./scripts/backup-local.sh

# Restaurar con script local
./scripts/backup-local.sh --restore backups/20260802/postgres_20260802_120000.sql.gz
```

### Variables de entorno requeridas

Antes de ejecutar `docker-compose up`, asegúrate de que el archivo `.env` contenga:

```bash
DB_PASSWORD=           # Obligatoria — sin fallback
JWT_SECRET=            # Obligatoria — sin fallback
JWT_REFRESH_SECRET=    # Obligatoria — sin fallback
JWT_SECRET_PREVIOUS=   # Opcional — claves anteriores para rotación sin downtime (comma-separated)
JWT_REFRESH_SECRET_PREVIOUS=  # Opcional — claves refresh anteriores para rotación sin downtime
CORS_ORIGINS=          # Obligatoria en producción — sin fallback
ENZONA_MERCHANT_UUID=  # Obligatoria para payment-service
ENZONA_API_KEY=        # Obligatoria para payment-service
ENZONA_SECRET=         # Obligatoria para payment-service
SEED_USER_PASSWORD=    # Obligatoria — sin default (la app falla si falta)
```

---

## 📊 Estado por Microservicio

| Servicio | Puerto | Lógica | CQRS | Saga | Outbox | Circuit Breaker | Idempotencia | Audit | Blacklist | API v1 | CSP+CSRF | SSR | Proxy | BD | DTOs | Tests | E2E | Env Validation | MFA |
|----------|--------|--------|------|------|--------|-----------------|--------------|-------|-----------|--------|-----|-----|-------|----|------|-------|-----|---------------|-----|
| **Gateway** | 3000 | Auth + Users + Proxy ✅ | — | — | — | — | — | ✅ | ✅ | ✅ | ✅ ✅ | — | ✅ | ✅ | ✅ | ✅ | ✅ ~100 | ✅ | ✅ |
| **product-service** | 3001 | CRUD + Categorías + Odoo Sync + Exchange + Reviews + Especificaciones ✅ | ✅ | — | — | — | — | — | — | ✅ | — | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| **order-service** | 3002 | CRUD + estados + Odoo Sync + order.paid + Stats ✅ | ✅ | ✅ | ✅ | — | — | — | — | ✅ | — | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| **payment-service** | 3003 | EnZona + Transfermóvil + QR API + WebSocket + webhook ✅ | — | — | ✅ | ✅ | ✅ | ✅ | — | ✅ | — | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| **inventory-service** | 3004 | Reserva + Deducción + Liberación + DLQ persistente + validate-stock ✅ | — | — | ✅ | ✅ | — | — | — | ✅ | — | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| **notification-service** | 3005 | Queue + DLQ + Email ✅ | — | — | — | — | — | — | — | ✅ | — | — | — | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| **Frontend** | 4200 | Angular 20 ✅ | — | — | — | — | — | — | — | ✅ | — | ✅ | ✅ | — | — | ✅ 811 | — | — | — |

---

## 📝 Convenciones

### Commits
```
feat:     Nueva característica
fix:      Corrección de bug
docs:     Documentación
style:    Formato
refactor: Refactorización
test:     Tests
chore:    Mantenimiento
```

### Código
- **Frontend**: Componentes standalone, Signals, interfaces en español (`IProducto`, `IOrden`)
- **Backend**: NestJS modules, DTOs con sufijo `Dto`, servicios con sufijo `Service`
- **Paquetes**: Usar **Yarn** (no npm)

---

## 📦 Panel de Administración

Se añadió un panel de administración bajo la ruta `/admin` con **17 componentes de sección** (más el shell de navegación) y **17 secciones**:

| Sección | Componente | Funcionalidad |
|---------|-----------|---------------|
| Dashboard | `AdminDashboardComponent` | Navegación sidebar con enlaces a todas las secciones |
| Overview | `AdminOverviewComponent` | KPIs de resumen (hoy/mes/mes anterior), ingresos mensuales, gráfico barras ingresos/órdenes (Chart.js), donut órdenes por estado, **embudo de conversión** (visitas → carrito → checkout → compra), top categorías, actividad reciente (audit feed), alertas stock bajo, top 5 productos vendidos, botones de exportación CSV (órdenes ventas/facturas + inventario) |
| **Estadísticas** | **`AdminStatsDashboardComponent`** | **8 KPIs (Ingresos, Órdenes, Ticket Promedio, Top Producto, En tránsito, Entregados, Mediana de entrega, Por enviar >48 h), gráficos barras ingresos/estado, tablas ventas por localidad/método pago, mezcla por tipo de envío, envíos por localidad, botones 7/30/90 días** |
| **Análisis** | **`AdminAnalisisComponent`** (`/admin/analisis`) | **Sub-pestañas Comparativas · Clientes · Cupones · Pagos · Stock. Comparativas (actual vs período anterior vs año anterior, series diaria/mensual, desgloses por localidad/método/categoría/producto y margen por categoría), retención (nuevos/recurrentes, recompra, cohortes, top clientes, en riesgo), cupones, pagos (éxito/fallo, reembolsos, QR estático), stock (rotación, cobertura, valor a coste, margen) e insights automáticos; exportación CSV por bloque y snapshots de KPIs** |
| Productos | `AdminProductsComponent` | **Solo lectura** — productos son fuente de Odoo, sin CRUD |
| Órdenes | `AdminOrdersComponent` | Listado de órdenes filtrable (estado, fechas, cliente), exportación CSV |
| **Detalle de orden** | **`AdminOrderDetailComponent`** (`/admin/orders/:id`) | **Vista completa de la orden: items, cliente, dirección, pago asociado (con reembolso), historial de estados, acciones enviar (tracking/carrier/costo) y entregar** |
| Usuarios | `AdminUsersComponent` | Gestión de usuarios con cambio de rol, activar/desactivar e invitaciones al panel (invitar / reenviar con selector de rol) |
| Cupones | `AdminCouponsComponent` | CRUD completo de cupones de descuento |
| Inventario | `AdminInventoryComponent` | Sincronizar con Odoo + reintentar deducciones fallidas + exportación CSV |
| Tasas de cambio | `AdminExchangeRatesComponent` | Gestión de tasas de cambio (CUP/MLC/USD) |
| Reseñas | `AdminReviewsComponent` | Moderación de reseñas (aprobar/rechazar) |
| Puntos de recogida | `AdminPickupLocationsComponent` | CRUD + activar/desactivar puntos de recogida |
| **Configuración** | **`AdminConfigComponent`** (`/admin/config`) | **Configuración de la tienda: nombre, logo, moneda predeterminada, impuesto por defecto, provincias con impuesto, costos de envío por provincia y activación de métodos de pago** |
| Auditoría | `AdminAuditComponent` | Log de auditoría (detalles `jsonb` formateados, badges por resultado, usuario con email) |
| Conciliación | `AdminConciliacionComponent` (`/admin/conciliacion`) | Importa el Excel de EnZona, cruza los pagos locales y muestra las diferencias por categoría con exportación |
| QR estático | `AdminQRStaticoComponent` (`/admin/qr-estatico`) | QR del comercio para imprimir + bandeja de pagos sin asignar del QR estático: asignar a una orden (con opción de forzar si el monto difiere) o ignorar, e historial reciente |

- **Backend**: `AdminAuditController`, `AdminUsersController`, `RolesController` (`/api/v1/admin/roles`) y `ConfigController` (`/api/v1/configuracion`) expuestos mediante el gateway con guardas `JwtAuthGuard` + `RolesGuard` — permisos granulares con `@Permission(module, action)` (30 endpoints anotados) y `@Roles('admin')` / `AdminGuard` donde aplica.
- **Guardia**: `AdminGuard` verifica la firma del JWT y que incluya el rol `admin` (`verifyAsync`, nunca `decode`); en el frontend, `adminGuard` solo acepta los 4 roles del panel (`admin`, `gestor_tienda`, `editor_contenido`, `solo_lectura`).
- **Roles y permisos (M8)**: endpoints CRUD de roles + catálogo de permisos (`GET /admin/roles`, `POST`, `PATCH`, `DELETE`, `GET /admin/roles/permisos`); los roles del sistema son inmutables y no se pueden borrar con usuarios asignados. La UI de gestión de roles se consume vía API (`AdminService.obtenerRoles()`) desde el formulario de invitación de usuarios.
- **Invitaciones al panel**: `POST /admin/users/invitar` (sin contraseña — hash de UUID aleatorio) y `POST /admin/users/:id/reinvitar` publican `user.invited` por Outbox; el `notification-service` envía el enlace `/invitacion?token=...` (TTL 72 h).
- **Frontend**: Rutas protegidas con `adminGuard`; `AdminService` centraliza todas las llamadas API del panel.
- **Productos = Odoo**: El catálogo de productos es de solo lectura en el admin; OdooSyncService sincroniza cada 5 min y es la única fuente de verdad.
- **Exportaciones CSV**: `GET /orders/export/csv?tipo=ventas|facturas|todos`, `GET /inventory/export/csv` y `GET /admin/users/export` (ver sección de endpoints); `AdminService.descargarCsv()` antepone BOM `\uFEFF` para compatibilidad con Excel.

---

## 🛠️ Notas Técnicas

### Redis — Conexiones separadas pub/sub

El `RedisService` usa conexiones **separadas** para publisher y subscriber. La conexión subscriber se crea con `lazyConnect` + `enableReadyCheck: false` para evitar el error *"Connection in subscriber mode, only subscriber commands may be used"*.

### Redis — Operaciones resilientes

- **`del()`** usa circuit breaker (`cbDel`) para tolerancia a fallos cuando Redis no está disponible.
- **`keys()`** usa `SCAN` en vez de `KEYS` para no bloquear Redis en producción (cursor-based iteration).
- **`xadd()`** usa circuit breaker (`cbXadd`) con fallback que retorna `null` (ver Outbox Pattern).

### Redis Streams

La comunicación entre microservicios usa **Redis Streams** con `XREADGROUP` (consumer groups), garantizando entrega incluso si un servicio está caído. Decisión y DLQ en [ADR-002](../../docs/decisiones/ADR-002-redis-streams-dlq.md) y [`REINTENTOS_Y_DLQ.md`](../../docs/operacion/REINTENTOS_Y_DLQ.md).

### Odoo — Single-flight auth

`OdooService` usa un patrón **single-flight** para autenticación: si múltiples callers async ven `uid=null`, solo la primera ejecuta `autenticar()`; las demás esperan la misma Promise (`authPromise`). Esto evita la race condition bajo carga donde se dispararían múltiples autenticaciones simultáneas.

### product-service — data-source propio

`product-service` usa su propio `data-source.ts` ubicado en `apps/ecommerce-enterprise/backend/services/product-service/src/data-source.ts`, garantizando que solo se registren las entidades del microservicio y evitando `EntityMetadataNotFoundError`.

### Tailwind CSS v4

El archivo `tailwind.config.js` apunta a las rutas reales del frontend:
```js
module.exports = {
  content: ['./apps/ecommerce-enterprise/frontend/src/**/*.{html,ts}'],
};
```

### EnZona SDK — Retry + HMAC + Token single-flight

- **Retry automático**: `conReintento()` ejecuta hasta 2 reintentos con backoff para errores transitorios (502/503/504, ECONNRESET, ETIMEDOUT, ECONNREFUSED, socket hang up).
- **HMAC seguro**: `validarFirma()` elimina prefijos `sha256=`/`sha512=` de la firma antes de comparar, y verifica longitud antes de `timingSafeEqual` para evitar excepción por buffers de distinto tamaño.
- **Token single-flight**: `obtenerAccessToken()` usa `tokenPromise` para que requests concurrentes compartan la misma Promise de refresh, evitando thundering herd cuando el token expira.

### Outbox — UUID v4

`OutboxService` genera UUID v4 para cada mensaje, evitando conflictos de IDs al persistir en PostgreSQL.

### Backup automático

Se incluye un sistema de backup que protege PostgreSQL, Redis y Odoo:

**Docker (automático cada 6h):** El servicio `backup` en `docker-compose.yml` ejecuta `scripts/backup.sh` dentro de un contenedor con `postgres:15-alpine`. Los backups se guardan en el volumen `backup-data` (`/backups`).

**Local (manual):** `scripts/backup-local.sh` ejecuta el backup desde el host. Requiere `pg_dump`, `redis-cli` y `curl` instalados localmente.

| Componente | Método | Archivo generado |
|------------|--------|------------------|
| PostgreSQL | `pg_dump --format=plain` + gzip | `postgres_YYYYMMDD_HHMMSS.sql.gz` |
| Redis | `BGSAVE` + `redis-cli --rdb` + gzip | `redis_YYYYMMDD_HHMMSS.rdb.gz` |
| Odoo | HTTP `/web/database/backup` (zip) | `odoo_YYYYMMDD_HHMMSS.zip` |

**Retención**: Por defecto 7 días (`BACKUP_RETENTION_DAYS`). Los archivos más antiguos se eliminan automáticamente.

**Restaurar PostgreSQL** (desde host):
```bash
gunzip -c backups/20260802/postgres_20260802_120000.sql.gz | \
  PGPASSWORD=$DB_PASSWORD psql -h localhost -U postgres -d ecommerce
```

O con el script local:
```bash
./scripts/backup-local.sh --restore backups/20260802/postgres_20260802_120000.sql.gz
```

**Redis — Persistencia AOF**: El contenedor Redis ahora usa `--appendonly yes` para persistencia duradera (AOF = Append Only File). Cada operación de escritura se registra en disco inmediatamente, previniendo pérdida de datos ante un reinicio del contenedor.

**Variables de entorno de backup:**

| Variable | Default | Descripción |
|----------|---------|-------------|
| `BACKUP_RETENTION_DAYS` | 7 | Días de retención de backups |
| `BACKUP_INTERVAL_SECONDS` | 21600 | Intervalo entre backups (6h) |
| `ODOO_MASTER_PWD` | admin | Master password de Odoo para backup HTTP |

### Pago por QR — Flujo asíncrono

El pago por QR sigue un modelo asíncrono con 3 capas de notificación:

1. **Frontend** envía `method: 'enzona_qr'` al crear el pago
2. **Backend** llama a la QRAPI de EnZona (`POST /qr/v1.0.0/qr/merchant`) en vez de Payment API
3. **EnZona** devuelve `qr_code` que se muestra al usuario como imagen QR (canvas)
4. El usuario escanea el QR con la app EnZona y paga
5. **EnZona** notifica al backend vía webhook (incluye `qr_code`; el backend correlaciona por `transactionId`, `qrCode` u `orderId`)
6. **Verificación unificada** (`PaymentVerificationService`, compartida con Wallet): los pagos QR se consultan en la QRAPI (`GET /qr/v1.0.0/qr/{qr_code}`). Si la QRAPI expone `transaction_uuid` confirmado (1116), se reutiliza el flujo Wallet (`GET /payments/{id}` → `POST /payments/{id}/complete`). Esta misma lógica la usan el webhook, el polling (cada 2 min / 1 h) y la verificación bajo demanda al abrir la página de éxito.
7. **WebSocket**: `PaymentsGateway` emite `payment-status-{orderId}` en tiempo real
8. **Polling** (fallback): el frontend consulta `GET /payments/order/{id}` cada 5s; la respuesta dispara verificación bajo demanda contra EnZona
9. El frontend redirige automáticamente a la página de éxito

**Reutilización de código Wallet ↔ QR**: los payloads comparten `calcularMontosPago()`, `normalizarMoneda()`, `generarMerchantOpId()` y `sanitizeEnzona()`; la verificación/transición atómica + Odoo + Outbox + WebSocket vive en `PaymentVerificationService`. El `terminal_id` del QR reutiliza `ENZONA_TERMINAL_ID` salvo que se defina `ENZONA_QR_TERMINAL_ID`.

**Variables de entorno relevantes**: `ENZONA_PAYMENT_PATH`, `ENZONA_TERMINAL_ID`, `ENZONA_QR_PATH`, `ENZONA_QR_STATUS_PATH`, `ENZONA_QR_TERMINAL_ID`.

**Expiración**: El QR expira a los 10 minutos. Countdown visible (MM:SS) que se pone rojo en los últimos 2 min. Si expira, botón "Generar nuevo QR" que devuelve al paso de confirmación. Si el pago pasa a `failed` (confirmado por el backend), el polling detiene el flujo de inmediato; los estados `pending`/`pending_verification` siguen a la espera de confirmación.

**Diagrama:**
```
Usuario → [QR visual] → escanea con app EnZona → paga
                                                      ↓
                                              EnZona webhook
                                                      ↓
                                    Doble verificación (GET EnZona)
                                                      ↓
                                    Actualizar BD → WebSocket → Frontend
                                                      ↓
                                              Polling (fallback)
                                                      ↓
                                        Redirigir a /checkout/success
```

### Pago con QR estático del comercio (sin QRAPI)

El cliente paga escaneando el **QR fijo del comercio** (impreso en el local o mostrado en el checkout) con la app EnZona e introduce el monto. El QR no lleva orden ni monto, así que la correlación se hace por **monto + moneda + ventana temporal**.

**Flujo (método `enzona_qr_statico`):**

1. El checkout crea la orden y llama a `POST /api/v1/payments/create` con `method: 'enzona_qr_statico'`.
2. `crearPagoQRStatico()` obtiene el QR del comercio (`GET /payments/vendor/code`) y lo cachea 24 h en Redis (`enzona:qr:statico:config`); crea el `Payment` en `pending_verification` y la `payment.transaction` de Odoo con `reference = order_<id>`.
3. El frontend muestra el QR (imagen de EnZona o `QrCodeComponent`) **sin countdown** y abre WebSocket + polling cada 5 s.
4. El cliente paga con la app; EnZona envía el webhook con `vendor_identity_code` y `amount`.
5. `procesarWebhookQRStatico()` busca el pago pendiente por **monto (tolerancia 0.001) + moneda + ventana (60 min)**, hace un claim atómico (`UPDATE … WHERE enzona_transaction_id IS NULL`) y verifica en EnZona (Wallet: `GET /payments/{uuid}` → `POST /complete`).
6. `PaymentVerificationService.finalizar()` publica `payment.completed`, actualiza Odoo, notifica por WebSocket y dispara la saga de la orden/inventario.
7. Si hay **0 o >1 candidatos**, el pago se guarda en `static_qr_payments` (`unassigned`) y se resuelve en el panel **`/admin/qr-estatico`**.
8. Si no llega el webhook, un cron cada 5 min reconcilia contra `GET /payments` (1504/1505) por monto + ventana.

**Endpoints (gateway):**

| Endpoint | Método | Descripción |
|---|---|---|
| `/api/v1/payments/qr/statico/config` | GET | QR del comercio para imprimir (admin) |
| `/api/v1/payments/qr/statico/pendientes` | GET | Pagos sin asignar (admin) |
| `/api/v1/payments/qr/statico/recientes` | GET | Historial reciente (admin) |
| `/api/v1/payments/qr/statico/:id/asignar` | POST | Asignar a una orden; `{ orderId, force? }` |
| `/api/v1/payments/qr/statico/:id/ignorar` | POST | Ignorar con motivo |

**Variables**: `ENZONA_FUNDING_SOURCE_UUID` (obligatoria si está activo) y `ENZONA_STATIC_QR_*` (ruta, verbo, vendor id, moneda, ventana). Desactivar con `ENZONA_STATIC_QR_ENABLED=false`.

**Migración**: `CreateStaticQrPayments1785911000000` crea `static_qr_payments` (16 columnas + 5 índices).

**Diseño, riesgos y operación**: [`ADR-003 — QR estático de EnZona`](../../docs/decisiones/ADR-003-qr-estatico-enzona.md).

### Pago con tarjeta (EnZona) — Redirección a página hosteada

El pago con tarjeta no procesa datos de la tarjeta en el sitio (garantía PCI DSS SAQ A): el usuario es redirigido a la página hosteada de EnZona y vuelve por una de **dos URLs** configuradas al crear el pago (`checkout.component.ts`):

| URL | Destino | Cuándo llega |
|-----|---------|--------------|
| `return_url` → `/checkout/success?orden={id}` | `CheckoutSuccessComponent` | Al confirmar el pago (también puede reportar rechazo del banco) |
| `cancel_url` → `/checkout/cancel?orden={id}` | `CheckoutCancelComponent` | Cuando el usuario sale **o** el pago falla (según soporte de EnZona, ambas vías llegan aquí) |

Flujo:

1. **Frontend** crea el pago con `return_url`/`cancel_url` apuntando a las dos rutas y guarda `pending_order_id` en `localStorage` (fallback si la pasarela no devuelve el parámetro de orden en la URL).
2. **payment-service** crea el pago con `POST /payment/v1.0.0/payments` (con `return_url`/`cancel_url` en el payload) y entrega `redirect_url` a EnZona.
3. El usuario paga en la página hosteada; la pasarela notifica al backend por **webhook** y redirige el navegador a una de las dos URLs adjuntando sus códigos como query params.
4. **`checkout-callback.ts`** (`leerCallbackEnzona()`) lee los parámetros de forma defensiva probando varios nombres comunes (`orden`, `transaction_id`, `status`…). Son **pistas de UX, no fuente de verdad**: el estado financiero definitivo lo decide siempre el backend (webhook + `GET` status).
5. **`/checkout/success`** carga la orden y consulta `obtenerPagoPorOrden()`; el estado visual sale del backend: verificando (polling 6 s × 20 hasta estado terminal), **exito**, **fallo**, **reembolsado** o **proceso** (sin estado terminal aún; el webhook lo resolverá).
6. **`/checkout/cancel`** consulta también el backend y distingue **fallo de pago** (backend reporta `failed`: tarjeta rechazada, saldo insuficiente…) de **cancelación del usuario** (sin cargo); si el backend confirma `completed` (caso defensivo), redirige a `/checkout/success`.

---

## 🐛 Bug Fixes Applied

The following bugs were identified and resolved across rounds 2–4 of the stability hardening pass.

### Round 2 (Bugs #7, #11–#15)

| # | Issue | Fix |
|---|-------|-----|
| #7 | Circuit breaker EnZona reuse | Investigated — separate breakers already existed in current code (no change needed) |
| #11 | Outbox concurrency guard | Added `isProcessing` flag + recursive `setTimeout` instead of `setInterval` to prevent overlapping polling cycles |
| #12 | Outbox ordering | Added `order: { creadoEn: 'ASC' }` to `find()` query so messages are published in creation order |
| #13 | Odoo auth race condition | Added single-flight `asegurarUid()` with shared `authPromise` — concurrent callers await the same Promise instead of firing parallel authentications |
| #14 | EnZona SDK retry + HMAC bug | `conReintento<T>()` retry helper (2 retries, backoff on 502/503/504, ECONNRESET, ETIMEDOUT); `validarFirma()` checks buffer length before `timingSafeEqual` and strips `sha256=`/`sha512=` prefix |
| #15 | Redis `del()` circuit breaker + `keys()` blocking | Wrapped `del()` in circuit breaker (`cbDel`); replaced `KEYS` with SCAN-based iteration |

### Round 5 (EnZona Two-Step Flow — Payment "Fallida")

| # | Issue | Fix |
|---|-------|-----|
| #16 | **EnZona payments marked "Fallida"** in admin module | EnZona requires a two-step flow: create (POST) then confirm (PUT `/payment/v1.0.0/payments/confirm/{transactionID}`). Without the second step, the payment expires and is marked as failed even though the user paid. Added `confirmarPago(transactionId)` to `IEnzonaService`, `EnzonaService`, `EnzonaMockService`, `CircuitBreakerService` (`confirmarPagoEnzona`), and wired it into `PaymentService.procesarWebhook()` — the payment is only marked `completed` if confirmation succeeds; otherwise it is marked `failed`. |

### Round 3 (Bug #16)

| # | Issue | Fix |
|---|-------|-----|
| #16 | No database backup | Automated Docker backup service (`pg_dump` + Redis `BGSAVE` + Odoo zip, every 6h) + manual host script; Redis AOF persistence enabled (`--appendonly yes`) |

### Round 4 (Bugs #18–#36)

| # | Issue | Fix |
|---|-------|-----|
| #18 | `claimIdleMs` too short for XREADGROUP | Changed from 30s to 180s (3 min) so consumers have enough time to process messages |
| #19 | Poison messages block the stream | JSON parse errors → ACK the message + send to `{stream}:dlq` dead-letter stream |
| #20 | Critical test coverage gap | Added tests for `HttpProxyService`, `OutboxService`, `AuthService`, `PaymentService` |
| #22 | No health checks in Docker | Added Docker `healthcheck` for all services; gateway `depends_on` with `service_healthy`; `/health` excluded from global prefix |
| #23 | CSP too permissive | Hardened: `script-src 'self'` (removed `'unsafe-inline'`), proper `connect-src`, `frame-ancestors 'none'` |
| #24 | Stale draft orders never expire | Cron every 10 min cancels draft orders older than 30 min, publishes `ORDER_CANCELLED` |
| #25 | OdooOrderSyncService no retry | `conReintento<T>()` retry helper already available from #14 (no additional change needed) |
| #27 | Outbox DLQ silent | Added `EventEmitter` + `onDLQ()` callback + `OutboxDLQEvent` interface for alerting when messages are dead-lettered |
| #28 | EnZona token thundering herd | Single-flight `obtenerAccessToken()` with `tokenPromise` (duplicate of #14, already resolved) |
| #29 | Redis subscriber drops events on reconnect | Added re-subscription via `ready` event listener — subscriptions restored automatically after reconnect |
| #30 | Odoo `executeMethod` wrong array nesting | Changed `[[id]]` to `[id]` in executeMethod calls |
| #31 | OdooOrderSyncService raw axios call | `resolverOdooProductId` now uses `odoo.searchRead()` instead of raw axios |
| #34 | Redis appendonly | Duplicate of #16 — AOF persistence already enabled |
| #35 | Dockerfiles hardcoded port | Added `ARG SERVICE_PORT=3000` + `EXPOSE ${SERVICE_PORT}` for configurable ports |
| #36 | No CHANGELOG | Created `CHANGELOG.md` at project root |

### Round 5 — Race conditions en payment-service (25/08/2026)

| # | Issue | Fix |
|---|-------|-----|
| RC-1 | Webhooks duplicados/concurrentes publicaban `payment.completed` múltiples veces → doble deducción de stock en inventory-service | `procesarWebhook()` y `procesarWebhookTransfermovil()` usan UPDATE condicional (`WHERE status NOT IN ('completed','failed','refunded')`); el evento Outbox solo se publica si la transición aplicó (`affected > 0`); duplicados se registran con status `'duplicate'` |
| RC-2 | `IdempotencyInterceptor` con lock no atómico (`GET` + `SET`) y fall-through: dos requests concurrentes con la misma key se procesaban ambos → doble cobro | Nuevo `RedisService.setNx()` (`SET key val EX ttl NX`); lock ocupado → espera + caché o **409 Conflict**; el lock se libera si el handler falla |
| RC-3 | Check-then-insert de `idempotencyKey` en `crearPago`/`crearPagoQR`/`crearPagoTransfermovil`: el perdedor fallaba con 500 dejando una transacción huérfana en EnZona | `guardarPagoConIdempotencia()` captura error PostgreSQL 23505 y retorna el pago existente |
| RC-4 | Polling (`verificarPagosPendientes`) en carrera con el webhook publicaba el evento dos veces | UPDATE condicional en el polling; solo publica si `affected > 0` |
| RC-5 | Webhook para transacción sin pago local publicaba `payment.completed` igualmente | Ya no se publica evento sin pago local (se registra como `failed` con mensaje explicativo) |

---

## ⚠️ Pendientes para Producción

| # | Área | Estado | Descripción |
|---|------|--------|-------------|
| 1 | **Reverse-proxy real en server.ts** | ✅ Implementado | `http-proxy-middleware` v4 con `on.error` (502/504), `on.proxyRes` (logging 5xx), `cookieDomainRewrite`, timeouts 30s |
| 2 | **Persistir Outbox en PostgreSQL** | ✅ Implementado | Outbox ya persiste en tabla `outbox_mensaje` |
| 3 | **Eliminar contraseñas hardcodeadas** | ✅ Resuelto | Seed usa `SEED_USER_PASSWORD` obligatorio (sin default) |
| 4 | **Verificación SSL/TLS** | ✅ Implementado | Ver sección [Verificación SSL/TLS](#-verificación-ssltls) |
| 5 | **Kubernetes manifests** | ✅ Implementado | K8s manifests en `k8s/` (namespace, configmap, deployments, services, ingress) |
| 6 | **CI/CD Pipeline** | ✅ Implementado | GitHub Actions: audit → lint → test → e2e → build → docker (7 imágenes) → security scan → deploy |
| 7 | **i18n** | ✅ Implementado | TranslationService + TransPipe + diccionario es-CU (200+ claves) |
| 8 | **Monitoreo** | ✅ Implementado | OpenTelemetry + Prometheus + Grafana + Alertmanager + correlation ID |
| 9 | **Outbox: pérdida silenciosa de eventos** | ✅ Resuelto | `xadd` null check — no marca publicado si circuit breaker fallback |
| 10 | **order.paid nunca publicado a Redis** | ✅ Resuelto | `ActualizarEstadoHandler` publica `ORDER_PAID` vía Outbox |
| 11 | **payment.completed sin items** | ✅ Resuelto | Webhook incluye items del pago; inventory-service tiene retry DLQ |
| 12 | **Outbox sin concurrencia + sin ORDER BY** | ✅ Resuelto | `isProcessing` flag + `setTimeout` recursivo + `ORDER BY creadoEn ASC` |
| 13 | **Odoo race condition en auth** | ✅ Resuelto | Single-flight (`authPromise`) para autenticación |
| 14 | **EnZona: sin retry + HMAC bug + token thundering herd** | ✅ Resuelto | `conReintento()`, HMAC length check, `tokenPromise` single-flight |
| 15 | **Redis: del() sin CB + keys() bloqueante** | ✅ Resuelto | `cbDel` circuit breaker + SCAN-based `keys()` |
| 16 | **Sin backup de base de datos** | ✅ Resuelto | pg_dump + Redis BGSAVE + Odoo backup automático cada 6h |
| 17 | **Race conditions en payment-service** | ✅ Resuelto | Transiciones atómicas en webhooks/polling, lock `SET NX` en idempotencia, manejo de 23505 en creación de pagos (ver [Race Conditions](#-race-conditions-en-payment-service)) |
| 18 | **Swagger público en producción** | ✅ Resuelto | Los 6 servicios usan `NODE_ENV !== 'production' \|\| SWAGGER_ENABLED === 'true'` + `addBearerAuth()` consistente |
| 19 | **Prometheus scrapea /metrics que nadie exponía** | ✅ Resuelto | `prom-client` integrado en `ObservabilityModule`; `/metrics` endpoint + `MetricsInterceptor` global en los 6 servicios |
| 20 | **OTel habilitado por defecto sin collector** | ✅ Resuelto | `OTEL_ENABLED` ahora requiere `true` explícito; `metricReader` → `metricReaders` (API deprecada); sin collector → error `PeriodicExportingMetricReader: metrics export failed` |
| 21 | **product-service sin tests unitarios** | ✅ Resuelto | 4 specs agregados: `product.controller.spec.ts`, `product.service.spec.ts`, `review.service.spec.ts`, `exchange-rate.service.spec.ts` |
| 22 | **E2e tests son no-ops** | ✅ Resuelto | 11 archivos E2E con ~100 tests reales usando `supertest` contra `AppModule` (ver Round 14) |
| 23 | **alert_rules.yml label incorrecto** | ✅ Resuelto | Cambiado `status` → `status_code` para coincidir con métricas de `prom-client` |
| 24 | **CI sin escaneo de dependencias** | ✅ Resuelto | Job `audit` con `yarn audit` antes del lint — fail on CRITICAL (Trivy ya existía para imágenes Docker) |
| 25 | **Sin connection pooling explícito** | ✅ Resuelto | `createTypeOrmConfig` configura poolSize, connectionTimeoutMillis, idleTimeoutMillis, acquireTimeoutMillis (configurables vía env) |
| 26 | **Variables de entorno sin validación en microservicios** | ✅ Resuelto | `EnvValidatorService` (`@project/env-validator`) registrado en los 6 servicios con vars requeridas por servicio — fail-fast al arrancar |
| 27 | **Sin documentación PCI DSS SAQ A** | ✅ Resuelto | `docs/operacion/PCI-DSS-COMPLIANCE.md` con 12 requisitos mapeados, arquitectura de pagos, garantía cero datos de tarjeta (Round 17) |
| 28 | **UI stubs en cambiarPassword/eliminarCuenta** | ✅ Resuelto | Métodos dedicados en `UserProfileService` → endpoints específicos del backend (Round 17) |
| 29 | **auth.service.spec.ts desactualizado (mockRedis)** | ✅ Resuelto | Reemplazado por `mockOutbox`/`OutboxService`; `saltRounds` 10→12; specs de MFA actualizados (Round 17) |
| 30 | **nginx.conf sin HTTPS ni TLS** | ✅ Resuelto | Server block HTTPS 443 con TLS 1.2/1.3, redirect HTTP→HTTPS, cipher suites modernas (Round 17) |
| 31 | **Sin Plan de Respuesta a Incidentes** | ✅ Resuelto | `docs/operacion/INCIDENT_RESPONSE.md` (1145 líneas): 11 playbooks, CSIRT, runbooks ×7 servicios, Anexos A–D (Round 17) |
| 32 | **CI sin DAST** | ✅ Resuelto | Job `dast` con OWASP ZAP Baseline Scan contra staging (Round 17) |
| 33 | **Sin HPA/PDB/NetworkPolicy en K8s** | ✅ Resuelto | `k8s/scaling-policies.yaml` con 2 HPA, 2 PDB, 3 NetworkPolicy (Round 17) |
| 34 | **Prometheus sin exportadores PG/Redis** | ✅ Resuelto | `postgres-exporter:9187` + `redis-exporter:9121` en staging compose y Prometheus config (Round 17) |
| 35 | **Liveness vs readiness sin distinguir** | ✅ Resuelto | `GET /health` = lightweight; `GET /health/readiness` = verifica deps (Round 17) |

---

### Round 6 — Seguridad y observabilidad (29/08/2026)

| # | Issue | Fix |
|---|-------|-----|
| 18 | Swagger UI accesible en producción en los 5 microservicios (solo gateway tenía `SWAGGER_ENABLED`) | Los 5 micro-servicios ahora usan `NODE_ENV !== 'production' \|\| SWAGGER_ENABLED === 'true'` + `addBearerAuth()` en todos |
| 19 | Prometheus scrapea `/metrics` en cada servicio pero nadie exponía el endpoint; OTel estaba deshabilitado por defecto | Nuevo `prom-client` integrado: `MetricsController` (`GET /metrics`), `MetricsInterceptor` (global vía `APP_INTERCEPTOR`), `metrics.registry.ts` (Counter + Histogram + default metrics); OTel habilitado por defecto en desarrollo; `/metrics` excluido del prefijo global |
| 20 | `alert_rules.yml` usaba label `status` en vez de `status_code` | Corregido para coincidir con las métricas de `prom-client` |
| 21 | product-service tenía 0 tests unitarios | Agregados 4 spec files: controller, service, review, exchange-rate |
| 22 | E2e tests eran no-ops condicionados a `RUN_E2E` — pasaban siempre sin ejecutarse | Reemplazado `if (!RUN_E2E) return` por `describe.skip` / `describeE2E` pattern |
| 23 | `inventory-sync.service.spec.ts` — mock de Redis sin `setNx` | Agregado `setNx: jest.fn().mockResolvedValue(true)` al mock |

---

### Round 7 — Frontend altos (30/08/2026)

| # | Issue | Fix |
|---|-------|-----|
| FE-1 | `zone.js` polyfill contradecía `provideZonelessChangeDetection()` en `app.config.ts` | Eliminado `"zone.js"` de `polyfills` en `project.json` |
| FE-2 | 401 concurrentes disparaban múltiples refresh en `error.interceptor.ts` (refreshPromise era variable local) | `refreshPromiseEnVuelo` movida a scope módulo con `.finally()` para deduplicar refreshes |
| FE-3 | `.toPromise()` deprecado en 10 lugares (4 archivos) | Reemplazado por `firstValueFrom()` en `payment.service.ts`, `auth.service.ts`, `exchange-rate.service.ts`, `forgot-password.component.ts` |
| FE-4 | 0 componentes con `OnPush` (crítico en modo zoneless) | `ChangeDetectionStrategy.OnPush` agregado a los 26 componentes |
| FE-5 | Sin `ngOptimizedImage` → CLS y mal LCP | `NgOptimizedImage` importado y `ngSrc` + `fill` aplicado en `ProductCard` |
| FE-6 | Accesibilidad casi nula: 3 aria, modales sin focus trap/Escape, toasts sin aria-live | `aria-live="polite"` en toastr, `role="dialog"` + `aria-modal` + `keydown.escape` en 2 modales |
| FE-7 | Zoom de producto solo por hover (inutilizable en táctil) | Agregados `touchstart`/`touchmove`/`touchend` handlers en `product-detail.component.ts` |
| FE-8 | Navbar sin menú móvil | Hamburger menu responsive con breakpoint `md:` + dropdown mobile + Escape |
| FE-9 | Fechas en inglés sin `LOCALE_ID` | `registerLocaleData(localeEsCu)` + `{ provide: LOCALE_ID, useValue: 'es-CU' }` en `app.config.ts` |
| FE-10 | SEO inexistente: sin Title/Meta, sin Open Graph | `SeoService` con Title/Meta/og:title/og:description/og:image aplicado en 8 páginas |
| FE-11 | Categorías hardcodeadas en `product-list.component.ts` | Categorías ahora se cargan desde API (`/products/categories`) con fallback a lista estática |
| FE-12 | `admin.routes.ts = []` vacío, sin ruta reset-password | Admin dashboard con navegación (Dashboard/Productos/Órdenes/Usuarios) + `ResetPasswordComponent` con formulario |
| FE-13 | `checkout.component.ts` con 1347 líneas | Validadores extraídos a `checkout.validators.ts`, lógica QR a `CheckoutQrService` (~1347→866 líneas) |
| FE-14 | Testing mínimo: 4 specs, 0 de componentes/servicios/guards/interceptores | 4 nuevos specs: `checkout.validators.spec.ts`, `error.interceptor.spec.ts`, `admin.guard.spec.ts`, `seo.service.spec.ts` (8 suites, 70 tests) |

### Round 8 — Observabilidad y estabilidad (30/08/2026)

| # | Issue | Fix |
|---|-------|-----|
| OBS-1 | `metricReader` deprecado en `@opentelemetry/sdk-node@0.221+` → warning "Please use `metricReaders` instead" | Cambiado `metricReader` → `metricReaders: [metricReader]` en `libs/observability/src/otel-setup.ts` |
| OBS-2 | OTEL habilitado por defecto en desarrollo sin collector OTLP → error `PeriodicExportingMetricReader: metrics export failed` cada 30s | `OTEL_ENABLED` ahora requiere `true` explícito; ya no se activa automáticamente en `NODE_ENV !== 'production'` |
| OBS-3 | `ServiceAuthModule` exportaba `ServiceJwtGuard` sin registrarlo como provider → `Nest cannot export a provider/module that is not a part of the currently processed module` | `ServiceJwtGuard` registrado como provider directo + `APP_GUARD` usa `useExisting` para referirse a la misma instancia |
| OBS-4 | `JsonLoggerService` mostraba `{}` en errores: objetos `Error` no tienen propiedades enumerables → `JSON.stringify()` produce `{}`, ocultando el mensaje real | Nuevo `serializarMensaje()` extrae `.message` de instancias `Error` y objetos con `.message` pero `JSON.stringify` vacío |

### Round 9 — Seguridad de producción (03/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| C-1 | JWT almacenado en `localStorage` — vulnerable a XSS | Tokens migrados a cookies `httpOnly + Secure + SameSite=Strict`. Backend emite cookies vía `@Res({ passthrough: true })`. Frontend usa `withCredentials: true`. `JwtStrategy` acepta cookie o header Bearer. |
| C-2 | Cupones con fallback a lista hardcodeada en frontend | Eliminado `CUPONES_VALIDOS` de `cart.service.ts`. Si el backend no responde → "Servicio no disponible". |
| C-3 | AuthGuard permite acceso sin verificación real de token | Guard ahora es `async` — espera `obtenerPerfil()` antes de conceder acceso. Ya no retorna `true` por la mera existencia de un string en localStorage. |
| H-1 | Webhook mock-complete accesible en producción | Gateway: requiere `@UseGuards(JwtAuthGuard, RolesGuard) @Roles('admin')`. Payment-service: `requireMockMode()` bloquea si `NODE_ENV=production` sin `ENZONA_MOCK=true`. |
| H-2 | CORS permite localhost por defecto en producción | `main.ts` lanza error si `CORS_ORIGINS` no está configurado cuando `NODE_ENV=production`. |
| H-3 | Seed con contraseña default `Admin123!` en docker-compose | `SEED_USER_PASSWORD` ahora usa `${SEED_USER_PASSWORD:?SEED_USER_PASSWORD es obligatorio}` — sin default. |
| H-4 | Contenedores corren como root | `user: "1000:1000"` añadido a los 8 servicios en `docker-compose.yml` (Dockerfiles ya tenían `USER appuser`). |
| H-5 | Sin rate limiting en endpoints de autenticación | `@Throttle({ default: { ttl: 60000, limit: 5 } })` en login/register, `limit: 10` en refresh. |
| H-6 | Sin DLQ formal — reintentos Odoo usan claves Redis ad-hoc | Nueva tabla `dlq_mensaje` en PostgreSQL. `InventorySyncService` guarda en DLQ cuando agota 5 reintentos (Odoo + payment-retry). |
| H-7 | Checkout no valida stock contra backend | Nuevo endpoint `POST /inventory/validate-stock` en inventory-service + proxy en gateway. `checkout.component.ts` llama al backend antes de procesar la orden (con fallback local si el backend no responde). |
| M-2 | Imágenes sin lazy loading | `loading="lazy"` añadido a 7 `<img>` tags en 5 componentes (product-detail thumbnails, cart, account, profile, product-list modal). |

### Round 10 — Infraestructura y validación (03/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| M-4 | CI sin escaneo de dependencias vulnerables | Añadido job `audit` en `.github/workflows/ci.yml` que ejecuta `yarn audit --level high` (warning) y falla si hay vulnerabilidades CRITICAL. El job corre antes del lint. Trivy ya existía para escaneo de imágenes Docker. |
| M-5 | Sin connection pooling explícito para PostgreSQL | Ya implementado en `libs/db/src/typeorm-config.ts`: `poolSize` (5 dev / 10 prod), `connectionTimeoutMillis` (5000), `idleTimeoutMillis` (30000), `acquireTimeoutMillis` (10000), todos configurables vía env (`DB_POOL_SIZE`, `DB_CONNECTION_TIMEOUT`, `DB_IDLE_TIMEOUT`, `DB_ACQUIRE_TIMEOUT`). |
| M-6 | Variables de entorno sin validación al inicio en microservicios | `EnvValidatorService` movido a lib compartido `@project/env-validator`. Registrado como provider en los 6 servicios (gateway + 5 microservicios). Variables requeridas ampliadas por servicio: gateway valida `JWT_SECRET`/`JWT_REFRESH_SECRET`, product/inventory validan credenciales Odoo, payment valida credenciales EnZona. Todos validan `DB_PASSWORD`. Fail-fast: el servicio no arranca si falta alguna variable. |

### Round 11 — SSR reverse-proxy y compilación frontend (04/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| SSR-1 | `server.ts` usaba `res.redirect(307)` como proxy → exponía URL del backend, perdía cookies/headers en cross-origin, fallaba con POST/PUT/DELETE | Reemplazado con `http-proxy-middleware` v4: `createProxyMiddleware` con `changeOrigin`, `cookieDomainRewrite: { '*': '' }`, `timeout`/`proxyTimeout` 30s |
| SSR-2 | Sin manejo de errores del proxy → conexiones colgadas indefinidamente | `on.error` devuelve 504 (timeout) o 502 (error de conexión) con JSON al cliente |
| SSR-3 | Sin logging de errores backend en SSR | `on.proxyRes` registra en `console.error` las respuestas 5xx del backend |
| SSR-4 | `http-proxy-middleware` no instalado como dependencia → import fallaba en producción | Instalado `http-proxy-middleware@4.2.0` vía `yarn add` |
| SSR-5 | API v4 usa `on: { error, proxyRes }` en vez de `onError`/`onProxyRes` (v3) | Migrado a API v4 con tipos explícitos (`Error & { code?: string }`, `IncomingMessage`, `ServerResponse`) |
| FE-15 | `TranslationService` inyectado como `private readonly t` en AccountComponent, OrderDetailComponent, OrdersComponent → TS2341 en templates | Cambiado a `readonly t` (acceso desde template requiere visibilidad no-privada) |
| FE-16 | `DatePipe` retorna `string \| null` pero pipe `trans` espera `string \| number` → TS2322 | Añadido `?? ''` null coalescing en las interpolaciones de fecha del template |

### Round 12 — i18n Frontend (05/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| M-3 | Sin i18n — todos los textos hardcodeados en español sin extractor de mensajes | Sistema de i18n custom: `TranslationService` + `TransPipe` (`\| trans`) con diccionario es-CU (200+ claves) |
| M-3a | Sin convención de claves de traducción | Claves en formato `feature.component.textName` (dot notation) organizadas por feature: `shared.*`, `auth.*`, `catalog.*`, `cart.*`, `checkout.*`, `orders.*`, `account.*`, `profile.*`, `settings.*`, `admin.*`, `wishlist.*`, `orderStatus.*`, `seo.*`, `error.*` |
| M-3b | Sin interpolación de parámetros dinámicos | Soporte `{{param}}` en valores de traducción con regex replacement: `{{ 'key' \| trans:{count: 5} }}` en templates o `this.t.translate('key', { count: 5 })` en TS |
| M-3c | Componentes shared con texto hardcodeado | Navbar (8 claves), Footer (6 claves), ProductCard (5 claves + `textoEtiqueta()` via `this.t.translate()`), NotFound (2 claves), BackButton (1 clave), QrCode (1 clave) |
| M-3d | Servicios y utilidades con mensajes hardcodeados | `ErrorInterceptor` (5 mensajes), `SeoService` (1 clave), `CartService` (2 cupón errores), `OrderService` (1 error), `order-status.util.ts` (`estadoEnEspanol()` acepta `TranslationService` opcional, `TIMELINE_STEPS` con `labelKey`) |
| M-3e | Feature components con texto hardcodeado | Auth: Login, Register (incl. password strength labels), ForgotPassword (incl. `[innerHTML]` con `<strong>`), ResetPassword. Catálogo: ProductList, ProductDetail (tabs con `labelKey`, stock split condicional, `[innerHTML]` entrega estimada). Carrito: Cart. Checkout: Checkout (pasos y métodos de pago con `labelKey` + `this.t.translate()`), Success, Cancel. Órdenes: Orders (tabs + `estadoEnEspanol`), OrderDetail (timeline `labelKey \| trans`). Cuenta: Account, Profile, Settings. Admin: Dashboard, Overview. Wishlist |
| M-3f | Inputs por defecto en español en componentes reutilizables | `NotFoundComponent` y `BackButtonComponent` cambiados de texto español por defecto a string vacío con fallback a traducción |

**Archivos creados:**
- `core/i18n/translation.service.ts` — Servicio con `translate(key, params?)`, `locale` signal, lookup con interpolación `{{param}}`
- `core/i18n/trans.pipe.ts` — Pipe puro `\| trans` que envuelve TranslationService
- `core/i18n/translations/es-cu.ts` — Diccionario 530+ líneas, 200+ claves organizadas por feature
- `core/i18n/index.ts` — Barrel export

**Archivos actualizados (29 componentes + 5 servicios/utilidades):**

---

## 🔒 Verificación SSL/TLS

Todas las comunicaciones externas (EnZona, Transfermovil, Odoo, SMTP) usan HTTPS con verificación de certificados habilitada. La comunicación interna entre microservicios es HTTP dentro del cluster K8s (TLS terminado en Ingress con cert-manager/Let's Encrypt).

### Componentes protegidos

| Componente | Variables de entorno | `rejectUnauthorized` por defecto |
|------------|---------------------|----------------------------------|
| **Odoo JSON-RPC** | `ODOO_REJECT_UNAUTHORIZED`, `ODOO_CA_CERT` | `true` |
| **EnZona API** | `ENZONA_REJECT_UNAUTHORIZED` | `true` |
| **Transfermovil API** | `TRANSFERMOVIL_REJECT_UNAUTHORIZED` | `true` |
| **HttpClient (gateway)** | `INTERNAL_REJECT_UNAUTHORIZED`, `INTERNAL_CA_CERT` | `true` |
| **CircuitBreakerService** | `INTERNAL_REJECT_UNAUTHORIZED`, `INTERNAL_CA_CERT` | `true` |
| **Redis** | `REDIS_TLS`, `REDIS_REJECT_UNAUTHORIZED` | TLS deshabilitado por defecto; `true` si habilitado |
| **SMTP** | `SMTP_TLS` (`auto`/`starttls`), `SMTP_REJECT_UNAUTHORIZED`, `SMTP_SECURE` | `true` |
| **Gmail API** | `SMTP_PROVIDER=gmail-api`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | OAuth 2.0 |
| **PostgreSQL (migraciones)** | Hardcoded en data-sources | `true` en producción |
| **Nginx** | HSTS header | `max-age=63072000; includeSubDomains; preload` |

### Protecciones en producción

1. **`EnvValidatorService.validarSSLProduccion()`** — Bloquea el arranque si cualquier `*_REJECT_UNAUTHORIZED=false` está configurado en `NODE_ENV=production`.
2. **`main.ts` guard** — Bloquea `NODE_TLS_REJECT_UNAUTHORIZED=0` en producción con `throw`.
3. **Redis TLS guard** — `REDIS_REJECT_UNAUTHORIZED=false` lanza error en producción si `REDIS_TLS=true`.
4. **Warning logs** — Todos los clientes HTTP emiten `⚠️ Verificación SSL DESHABILITADA` si se desactiva en desarrollo.

### CA Certs personalizados

Para certificados internos autofirmados, configure la ruta al CA bundle:

```bash
ODOO_CA_CERT=/etc/ssl/certs/odoo-ca.pem
INTERNAL_CA_CERT=/etc/ssl/certs/internal-ca.pem
```

### Tests

| Archivo | Cobertura |
|---------|-----------|
| `libs/env-validator/src/env-validator-ssl.spec.ts` | 12 tests — validación de variables inseguras en producción |
| `libs/odoo-client/src/odoo-ssl.spec.ts` | 5 tests — httpsAgent con rejectUnauthorized y CA cert |
| `libs/redis/src/redis-tls.spec.ts` | 6 tests — TLS habilitado/deshabilitado, rejectUnauthorized, bloqueo en producción |
| `backend/src/app/common/http-client.spec.ts` | 5 tests — httpsAgent para URLs https vs http |
| `inventory-service/src/app/circuit-breaker-ssl.spec.ts` | 4 tests — httpsAgent y delegación Odoo |
| `notification-service/src/app/notification-smtp-tls.spec.ts` | 6 tests — STARTTLS, rejectUnauthorized, puerto 465 vs 587 |
| `notification-service/src/app/gmail-api.provider.spec.ts` | Tests — Gmail API provider, OAuth token refresh, encoding, error handling |

### Round 13 — Verificación SSL/TLS (06/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| SSL-1 | 8 archivos de migración usaban `rejectUnauthorized: false` en producción | Cambiado a `rejectUnauthorized: true` |
| SSL-2 | Odoo `https.Agent` sin `rejectUnauthorized` explícito ni CA cert | Agregado `ODOO_REJECT_UNAUTHORIZED` + `ODOO_CA_CERT` |
| SSL-3 | `HttpClient` del gateway sin `httpsAgent` | Agregado `INTERNAL_REJECT_UNAUTHORIZED` + `INTERNAL_CA_CERT` con `httpsAgent` reutilizable |
| SSL-4 | `CircuitBreakerService` usa `axios.get/post/patch` sin agente TLS | Agregado `httpsAgent` compartido con verificación SSL |
| SSL-5 | Redis sin opción TLS | Agregado `REDIS_TLS` + `REDIS_REJECT_UNAUTHORIZED` con bloqueo en producción |
| SSL-6 | SMTP sin STARTTLS ni verificación de certificado | Agregado `SMTP_TLS` (auto/starttls) + `SMTP_REJECT_UNAUTHORIZED` |
| SSL-7 | `.env.example` tenía `TRANSFERMOVIL_REJECT_UNAUTHORIZED=false` | Cambiado a `true`; agregadas vars SSL en `.env.production` y `.env.staging` |
| SSL-8 | `EnvValidatorService` no validaba configuración SSL | Agregado `validarSSLProduccion()` que bloquea arranque con `*_REJECT_UNAUTHORIZED=false` |
| SSL-9 | Nginx sin header HSTS | Agregado `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` |
| SSL-10 | `NODE_TLS_REJECT_UNAUTHORIZED=0` posible sin protección | Guard en `main.ts` que lanza error fatal en producción |
| SSL-11 | `import * as cookieParser` causaba TS2349 | Cambiado a `import cookieParser from 'cookie-parser'` |

### Round 14 — E2E Tests completos (15/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| E2E-1 | Sin pruebas E2E de flujos críticos (checkout, catálogo, inventario, productos admin, cupones) | Creados 11 archivos de pruebas E2E en `backend-e2e/src/ecommerce-backend/` con ~100 tests cubriendo todos los endpoints del gateway |
| E2E-2 | E2E tests previos eran solo smoke tests (1 test por servicio, skip por defecto) | Nuevos tests usan `supertest` contra `AppModule` real (no requieren `RUN_E2E`), cubren flujos completos y validaciones de permisos (401/403) |
| E2E-3 | Sin cobertura de permisos admin vs usuario en E2E | Tests verifican que usuarios no-admin reciben 403 en endpoints admin, y que sin token se recibe 401 |
| E2E-4 | Sin cobertura de validación de DTOs en E2E | Tests envían payloads inválidos y verifican respuestas 400 |
| E2E-5 | Tabla "Estado por Microservicio" no reflejaba cobertura E2E | Añadida columna "E2E" con `✅ ~100` para el gateway |

**Archivos creados:**
- `checkout-flow.e2e-spec.ts` — Flujo completo Carrito → Checkout → Pago (12 tests)
- `catalog-stock.e2e-spec.ts` — Catálogo + Stock + Inventario (11 tests)
- `inventory-deduction.e2e-spec.ts` — Deducción inventario tras pago (7 tests)
- `product-crud.e2e-spec.ts` — CRUD Productos admin + permisos (10 tests)
- `coupon.e2e-spec.ts` — Cupones CRUD + validación + permisos (11 tests)
- `orders.e2e-spec.ts` — Órdenes listar/detalle/PDF + estados (9 tests)
- `reviews.e2e-spec.ts` — Reseñas CRUD + validaciones (8 tests)
- `admin-users.e2e-spec.ts` — Admin usuarios + auditoría (8 tests)
- `exchange-rates.e2e-spec.ts` — Tipos de cambio + conversión (7 tests)
- `notifications.e2e-spec.ts` — Notificaciones + DLQ + retry (8 tests)
- `pickup-locations.e2e-spec.ts` — Puntos de recogida + permisos (9 tests)

---

### Round 15 — Gmail API + SMTP mejorado (19/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| SMTP-1 | SMTP no soportaba Gmail STARTTLS (puerto 587) automáticamente | `requireTLS: true` se activa automáticamente cuando `SMTP_PORT=587` |
| SMTP-2 | No se podía configurar SSL explícito para puerto 465 | Agregada `SMTP_SECURE` (true/false/auto) — auto detecta por puerto |
| SMTP-3 | Sin verificación de conexión SMTP al arrancar | `transporter.verify()` no-bloqueante con ✅/⚠️ logs |
| SMTP-4 | No existía alternativa a SMTP para envío de email | Nuevo `GmailApiProvider` — envío via REST/OAuth 2.0 (`/gmail/v1/users/me/messages/send`), sin dependencias externas (usa `https` nativo de Node.js) |
| SMTP-5 | No se podía seleccionar entre SMTP y Gmail API | Agregada `SMTP_PROVIDER` (smtp \| gmail-api) con patrón Strategy en `notification-queue.service.ts` |
| SMTP-6 | Faltaban credenciales Gmail API causaba crash | Fallback automático a SMTP si `GMAIL_CLIENT_ID`/`GMAIL_CLIENT_SECRET`/`GMAIL_REFRESH_TOKEN` están vacíos |
| SMTP-7 | Logs no mostraban modo de conexión | Logs ahora muestran `📧 Provider: SMTP host:port modo=plain/STARTTLS/SSL-TLS` o `📧 Provider: Gmail API (REST/OAuth 2.0)` |
| SMTP-8 | Variables de entorno Gmail API no documentadas | Agregadas `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` al `.env.example` y sección de configuración |
| SMTP-9 | `SMTP_PORT` leído como string por ConfigService causaba `modo=plain` en vez de `STARTTLS` cuando puerto=587 | Agregado `const port = Number(smtpPort)` en `initSmtp()` — comparaciones `port === 587` y `port === 465` ahora funcionan correctamente |
| SMTP-10 | Gmail SMTP rechazaba autenticación con `535-5.7.8 BadCredentials` | Corregido `SMTP_USER` en `.env` a la cuenta Gmail real + App Password válido de 16 caracteres generado desde https://myaccount.google.com/apppasswords |

### Round 16 — Hardening de producción (20/09/2026)

Correcciones de seguridad B2–B4 (XSS/CSP/cookies) y R1–R8 (PCI DSS, MFA, rotación JWT, SIEM, rate limiting, SAST, backups, TLS).

| # | Issue | Fix |
|---|-------|-----|
| B2 | CSP `img-src` permitía `data:` — vector XSS vía SVG con JS embebido | Removido `data:` de `img-src` en `security-headers.middleware.ts` + `nginx.conf`; `SafeUrlPipe` convierte `data:image/` a blob URLs |
| B3 | Cookies JWT sin `httpOnly`/`secure`/`sameSite` consistente | Verificado: `cookie.util.ts` ya usa `httpOnly:true` + `secure:isProduction` + `sameSite:'strict'` consistentemente |
| B4 | `[innerHTML]` sin sanitización — XSS almacenado posible | Creado `SafeHtmlPipe` con `DomSanitizer.sanitize()` aplicado en `product-detail` y `forgot-password` |
| R1 | DTOs de pago sin documentación PCI DSS de tokenización | Documentado en `crear-pago.dto.ts` y `webhook-pago.dto.ts`: backend nunca recibe datos de tarjeta (SAQ A) |
| R2 | MFA opcional para admins — incumple PCI DSS Req. 8.3 | Login bloqueado para `rol === 'admin'` sin MFA; evento SIEM `AUTH_MFA_REQUIRED` |
| R3 | Sin rotación de JWT secrets sin downtime | `jwt.strategy.ts` usa `secretOrKeyProvider` con `JWT_SECRET_PREVIOUS`; `auth.service.ts` soporta `JWT_REFRESH_SECRET_PREVIOUS` |
| R4 | Eventos de seguridad sin logging centralizado | `JsonLoggerService.security()` emite 11 tipos de eventos SIEM estructurados; conectado en auth, CSRF, throttler |
| R5 | Rate limiting solo por IP — evasión con IP rotativa | `UserAwareThrottlerGuard` limita por `userId` para autenticados, por IP para anónimos; evento SIEM al exceder |
| R6 | CI sin SAST — vulnerabilidades de código no detectadas | Añadido job `sast` con Semgrep (OWASP Top 10, XSS, injection, JWT, express) en `.github/workflows/ci.yml` |
| R7 | Sin estrategia de backup/DR documentada | Creado `docs/operacion/SECURITY.md` con procedimientos de backup PostgreSQL/Odoo/Redis, RTO <4h, RPO <24h, failover |
| R8 | TLS en backend no documentado | Documentado en `docs/operacion/SECURITY.md`: TLS termina en reverse proxy, backend en HTTP interno, config Nginx de ejemplo |

### Round 17 — PCI DSS, Plan de Incidentes, Hardening final (21/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| P1 | Sin documentación formal PCI DSS SAQ A | Creado `docs/operacion/PCI-DSS-COMPLIANCE.md`: arquitectura de pagos (diagrama), mapeo 12 requisitos PCI DSS, detalles de tokenización EnZona/Transfermovil/Mock, garantía frontend/backend de cero datos de tarjeta |
| P2 | UI stubs: `cambiarPassword()` y `eliminarCuenta()` no hacían nada real | `UserProfileService.cambiarPassword(id, passwordActual, passwordNueva)` → `PATCH /users/:id/password`; `eliminarCuenta(id)` → `DELETE /users/:id`; `OdooHttpService.patch()` soporta `subPath` opcional |
| P3 | `auth.service.spec.ts` usaba `mockRedis`/`RedisService` en vez de `mockOutbox`/`OutboxService` | Reemplazado import `RedisService` → `OutboxService`; `mockRedis.xadd()` → `mockOutbox.guardar()` con `objectContaining`; `saltRounds` corregido 10 → 12 |
| P4 | `auth.controller.spec.ts` y `mfa.service.spec.ts` desactualizados tras R2 (MFA requiere password + code para desactivar) | `auth.controller.spec.ts`: `desactivarMfa(body, req)` con `{ password, code }`; `mfa.service.spec.ts`: 5 tests cubriendo usuario no existe, sin totpSecret, contraseña incorrecta, código inválido, y éxito |
| P5 | `nginx.conf` sin HTTPS — solo puerto 80, sin `server_name`, sin TLS | Agregado server block HTTPS (443) con TLS 1.2/1.3, cipher suites modernas, cert paths para cert-manager; redirect HTTP→HTTPS; `server_name` con instrucción de configuración por dominio |
| P6 | Sin Plan de Respuesta a Incidentes — requisito PCI DSS Req. 12.10 | Creado `docs/operacion/INCIDENT_RESPONSE.md` (1145 líneas): 11 playbooks (PB-01 a PB-11), 7 categorías de incidentes, 4 niveles de severidad con SLA, equipo CSIRT (6 roles), runbooks operacionales ×7 servicios, mapeo de alertas Prometheus, recuperación Redis Streams, rollback/deployment, Anexos A–D |
| P7 | Anexo A del PRI con contactos vacíos sin horarios ni instrucciones | Agregados horarios (24/7 on-call, Lun-Vie 9-18), roles faltantes (Comunicaciones, Datos, Scribe), canal permanente `#seguridad-ops`, marcadores ⚠️ para obligatorios pre-producción, instrucciones de revisión semestral |
| P8 | `auth.service.ts` aún usaba `redis.xadd()` directamente en vez de `OutboxService.guardar()` | `registrar()` y `reenviarVerificacion()` ahora usan `this.outbox.guardar()` — consistente con order/payment/inventory services |
| P9 | CI sin DAST | Agregado job `dast` con OWASP ZAP Baseline Scan contra staging en `.github/workflows/ci.yml` |
| P10 | Sin HPA/PDB/NetworkPolicy en K8s | Creado `k8s/scaling-policies.yaml` con 2 HPA, 2 PDB, 3 NetworkPolicy |
| P11 | Prometheus sin exportadores de PostgreSQL ni Redis | Agregados `postgres-exporter:9187` y `redis-exporter:9121` en `docker-compose.staging.yml` y `prometheus.yml` |
| P12 | Liveness vs readiness sin distinguir | `GET /health` → lightweight (status + timestamp); `GET /health/readiness` → verifica Redis, DB, Odoo |

**Evaluación de calidad (SitioPerfecto): 100/100** — 10/10 ítems del checklist cumplidos, 12/12 requisitos PCI DSS aplicables cumplidos, 19/19 controles de seguridad verificados, 94/94 test suites pasando.

### Round 18 — Admin panel, Forgot/Reset password, Frontend-Backend alignment (23/09/2026)

| # | Issue | Fix |
|---|-------|-----|
| ADM-1 | Admin panel solo tenía Dashboard + Overview (placeholders) | Expandido a **11 componentes** en 9 secciones: Products (solo lectura/Odoo), Orders (cambio estado), Users (cambio rol), Coupons (CRUD), Inventory (sync/retry Odoo), ExchangeRates, Reviews (moderación), PickupLocations (CRUD+toggle), Audit |
| ADM-2 | Productos permitían CRUD en admin cuando Odoo es fuente de verdad | CRUD de productos eliminado del admin; `AdminProductsComponent` es solo lectura; OdooSyncService sincroniza cada 5 min |
| ADM-3 | Backend tenía endpoints sin UI admin: forgot-password, reset-password, GET /users/me, POST /orders/:id/cancel, POST /inventory/sync, POST /inventory/retry-odoo | Todos los endpoints ahora tienen UI correspondiente en el panel admin |
| FB-1 | `cerrarSesion()` no llamaba al backend — solo limpiaba estado local | `AuthService.cerrarSesion()` ahora invoca `POST /auth/logout` antes de limpiar estado |
| FB-2 | Sin flujo de forgot/reset password en frontend | `ForgotPasswordComponent` + `ResetPasswordComponent` conectados a `POST /auth/forgot-password` y `POST /auth/reset-password` |
| FB-3 | `IUsuario.rol` usaba valor `'usuario'` inconsistente con backend | Cambiado a `'customer'` en toda la interfaz y tests |
| FB-4 | Coupon validate endpoint requería auth innecesariamente | Agregado `@Public()` en coupon validate para permitir validación sin autenticación |
| T-1 | 4 tests frontend preexistentes fallando | Corregidos: `settings.component.spec.ts` (rol + métodos), `checkout.validators.spec.ts` (teléfono fijo válido), `safe-url.pipe.spec.ts` (jsdom blob URL), `error.interceptor.spec.ts` (refresh retry loop) |
| T-2 | Sin tests para componentes y servicio admin | Creados: `admin.service.spec.ts` (22 tests), 9 component specs (37 tests total) |
| T-3 | Sin tests para forgot-password/reset-password en backend | Agregados: `auth.controller.spec.ts` (forgotPassword + resetPassword), `auth.service.spec.ts` (solicitarReset + resetPassword = 6 tests) |
| T-4 | Sin test para GET /users/me, POST /orders/:id/cancel, POST /inventory/sync, POST /inventory/retry-odoo | Agregados tests en `users.controller.spec.ts`, `order-proxy.controller.spec.ts`, `inventory-proxy.controller.spec.ts` |
| DB-1 | Sin columnas para reset de contraseña en tabla `users` | Migración `AddResetTokenColumns`: agrega `reset_token` (varchar 255, unique) y `reset_token_expires_at` (timestamptz) — tokens expiran a 1h |

**Resultado**: 653 frontend tests (0 fallos), ~818 backend tests (0 fallos).

### Round 19 — Reembolsos, ciclo logístico, dashboard analítico y CRM de clientes (oct–nov 2026)

| # | Área | Cambio |
|---|------|--------|
| RF-1 | **Reembolsos** | `PaymentService.refund(paymentId)` solicita el reembolso a EnZona (`POST /payments/{id}/refund`) mediante el circuit breaker `EnzonaRefund` (con fallback) y marca el pago como `refunded` de forma **atómica** (UPDATE condicional — evita dobles reembolsos y carreras con webhooks), publicando `payment.refunded` por Outbox. Estados terminales ampliados a `completed`, `failed`, `refunded` |
| RF-2 | Reembolsos — API | Endpoints admin `GET /payments/admin/list` y `POST /payments/:id/refund` en payment-service, reenviados por `payment-proxy.controller` del gateway |
| RF-3 | **Ciclo logístico** | `POST /orders/:id/ship` (tracking, mensajería, costo) y `POST /orders/:id/deliver`; `EnviarOrdenDto`; nuevo `GET /orders/:id/history` |
| RF-4 | Logística — datos | Entidad `OrderStatusHistory` + migración `CreateOrderStatusHistory` (`from_status`, `to_status`, `user_id`, `user_name`, `timestamp`) y migración `AddOrdersLogisticsColumns` (`tracking_number`, `carrier`, `shipping_cost`, `shipped_at`, `delivered_at`). `CreateInitialSchema` declaraba `orders.status VARCHAR(20)` **sin** CHECK; las migraciones SQL `20261020_add_order_logistics.sql` y `20261021_add_order_refunded.sql` crean/reemplazan `orders_status_check` con **8 estados**: `draft`, `confirmed`, `pending_verification`, `paid`, `shipped`, `delivered`, `cancelled`, `refunded` |
| DA-1 | **Dashboard analítico** | Nuevos endpoints en `StatsController`: `GET /stats/summary` (KPIs hoy/mes/mes anterior), `/stats/revenue-monthly`, `/stats/funnel`, `/stats/top-categories` y `POST /stats/event` (`RegistrarEventoFunnelDto`). Tabla `funnel_events` + migración `CreateFunnelEvents` con índice `(event_type, created_at)` |
| DA-2 | Dashboard — UI | `AdminOverviewComponent` ampliado: KPIs de resumen, ingresos mensuales, **gráfico de embudo de conversión** (visitas → carrito → checkout → compra), top categorías y botones de exportación CSV; las 10 llamadas se resuelven en paralelo con `Promise.allSettled` (un fallo parcial no rompe el dashboard) |
| DA-3 | **Detalle de orden (admin)** | Nuevo `AdminOrderDetailComponent` en `/admin/orders/:id`: items, datos del cliente, dirección, pago asociado con acción de reembolso, historial de estados y acciones enviar/entregar |
| M1-1 | **M1 — Dashboard (verificación y completes)** | Al revisar M1 se constató que el dashboard **no renderizaba tres de sus cinco entregables**: `monthlyRevenueChart`, `funnelChartData` y `topCategorias` se calculaban y se guardaban en señales sin ningún `trans` ni `<canvas>` que los mostrará, y el valor de `obtenerResumenKpis()` se descartaba con el comentario `no signal assignment needed`. Ahora se muestran el gráfico de 12 meses (+ badge de **variación mes vs mes** en %), el embudo con tasas por etapa, la tabla Top 10 categorías y el donut con los **8 estados** de orden (antes sólo 4). Las tarjetas KPI se cambiaron al conjunto de M1: ventas de hoy, ventas del mes, pedidos del mes, ticket promedio, clientes nuevos (`/admin/users/kpi`) y productos con stock bajo; `top-products` pasó de `limit=5` a `limit=10`. Se corrigió también el tipo `TopCategory`, que estaba declarado como `TopProduct[]` |
| M1-2 | **M1 — Tracking del embudo** | El backend ya exponía `POST /api/v1/analytics/event` (`AnalyticsProxyController` → `stats/event`, sin autenticación de forma deliberada: las visitas y los carritos vienen de anónimos), pero **ningún componente lo llamaba**, así que el embudo siempre era cero. Nuevo `AnalyticsService` en `core/services/analytics.service.ts`: fire-and-forget (un fallo de analítica nunca rompe la navegación), sólo activo en navegador (SSR no registra), `sessionId` persistido en `sessionStorage` y opción `unaPorSesion` para no inflar una etapa. Eventos: `visit` (catálogo), `cart` (`CartService.agregar`), `checkout` (`CheckoutComponent`) y `purchase` (`CheckoutSuccessComponent`, sólo cuando el retorno trae orden). Se inyecta como **campo** — nunca dentro de `ngOnInit`, donde `inject()` no tiene contexto inyectable |
| M1-3 | **M1 — Exportación de clientes** | Añadido el botón **Exportar Clientes (CSV)** en el dashboard con `AdminService.exportarClientesCsv()` → `GET /admin/users/export`, cerrando el requisito de M1 de exportar ventas, pedidos y clientes |
| SH-1 | **M6 — Zonas de envío (backend)** | Nueva entidad `ShippingZone` (tabla `shipping_zones`) con migración `CreateShippingZones1785743000000`: `provincias`, `tarifa_fija`, `envio_gratis_desde`, `tarifa_por_kg`, `metodos_envio` y `activo`. `ShippingZonesService` implementa CRUD + `cotizar(provincia, subtotal, pesoKg)`, que devuelve costo, si aplica envío gratis y los métodos habilitados (si ninguna zona cubre la provincia devuelve costo 0 para no romper el checkout). Endpoints en `GET`/`POST`/`PATCH`/`DELETE /api/v1/envios/zonas` con `AdminGuard` + `PATCH /:id/activo`, y **`GET /envios/zonas/cotizar`** sin guard (el checkout cotiza antes del pedido y con invitados). `ShippingModule` registrado en `AppModule` |
| SH-2 | **M6 — zonas aplicadas** | ✅ Migración `CreateShippingZones1785743000000` **ejecutada**. **UI admin**: nuevo `AdminShippingZonesComponent` en `/admin/shipping-zones` con CRUD de provincias, tarifa fija, umbral de envío gratis, recargo por kg, métodos disponibles y activado/desactivado; el editor `costosEnvioPorProvincia` se **eliminó** de `/admin/config` y ahora enlaza a la nueva pantalla. **Checkout**: `CartService.costoEnvio` siempre cotiza la API real vía `GET /envios/zonas/cotizar` y, cuando ninguna zona cubre la provincia o falla la llamada, devuelve `costo: 0` (el backend ya responde con 0 en esos casos) |
| CF-1 | **Configuración de tienda** | Nuevo `ConfigController` en `/api/v1/configuracion` (`GET`, `PATCH`, `PATCH /metodos-pago/activar\|desactivar`) protegido con `AdminGuard`; entidad `ConfiguracionTienda` (nombre, logo, moneda predeterminada, impuesto, provincias con impuesto, costos de envío por provincia, métodos de pago activos, `version`) y `AdminConfigComponent` en `/admin/config` |
| EX-1 | **Exportaciones CSV** | `GET /orders/export/csv?tipo=ventas\|facturas\|todos` (admin), `GET /inventory/export/csv` (admin) y `GET /admin/users/export` (admin). El frontend usa `AdminService.descargarCsv()`, que antepone BOM `\uFEFF` para que Excel respete los acentos |
| CRM-1 | **CRM de clientes** | Migración `AddSegmentoYNotasAUser`: agrega `segmento` (varchar 30) y `notas` (text) a `users`. `UsersService.obtenerKpiClientes()` calcula total de clientes (excluyendo `admin`) y altas del mes vs el mes anterior, expuesto en `GET /admin/users/kpi` |
| CRM-2 | CRM expuesto | Rutas ahora disponibles: `GET /admin/users/clientes` (paginación+filtros), `PATCH /admin/users/:id/segmento`, `POST /admin/users/recalcular-segmento` (recalcula todos), `GET /admin/users/export/crm` (CSV con segmento+notas) |
| OB-1 | **Outbox** | Migración `AlignOutboxMensajeSchema`: alinea `outbox_mensaje` con `OutboxMensajeEntity` (renombra `creado_en`→`creadoEn`, `publicado_en`→`publicadoEn`, `dead_lettered_en`→`deadLetteredEn`, `ultimo_error`→`ultimoError`; normaliza tipos; convierte `id` a UUID solo si todos los valores son UUID válidos). Era necesario porque `CreateInitialSchema` creaba la tabla en snake_case mientras la entidad usa camelCase y `synchronize: false` — cualquier SELECT fallaba con *column "creadoEn" does not exist*. Idempotente |
| OB-2 | Outbox — IDs | Generación de `id` con UUID v4 (`Fix Outbox id generation: use UUID v4`, commit `544e4f6`) |
| FX-1 | Correcciones | `AddOrdersLogisticsColumns` materializa columnas que la entidad `Order` declaraba sin migración (el listado de órdenes y las estadísticas devolvían 500 con *column "tracking_number" does not exist*); se eliminó un bloque duplicado del CRM en `users.service.ts`; `UsersModule` se expone a través de `@app-modules/users` (`UsersWrapperModule`) |
| SH-3 | **M6 — transporte y anti-tampering** | El checkout envía `shippingCost` (ya convertido a la moneda de la orden) y `OrderProxyController.crear` lo **re-cota en el gateway** con `ShippingZonesService`: sólo si la provincia tiene zona activa y la orden es CUP (para `recogida` o monedas ≠ CUP se conserva lo enviado, y cualquier fallo al cotizar devuelve el body original para no bloquear el pedido). `CrearOrdenDto` (+`@IsNumber @Min(0) @IsOptional`), `CrearOrdenCommand`, `CrearOrdenHandler` y `OrderService.crear` persisten `orders.shipping_cost` (2 decimales, 0 si el cupón validado trae envío gratis). El método de envío elegido viaja dentro de `direccionEnvio.metodoEnvio` (jsonb), sin migración. **Cobro consistente**: `OrderService.crear` calcula `total = max(0, subtotal − descuento + envío)`, igual al monto que cobra el pago, y el PDF imprime la fila *Envío* con el monto real cuando no es gratis. **Recogida sin cargo**: `tipoEnvio='recogida'` no cobra envío (`CartService.setCobrarEnvio` lo desactiva desde el checkout, la re-cota del gateway la salta y persiste `shippingCost = 0`) |
| SH-4 | **M6 — cliente** | `OrderDetailComponent` muestra el costo de envío real de la orden (antes estaba hardcodeado "GRATIS"), la fila *Descuento (N%)* cuando la orden tiene cupón y la guía de despacho (`trackingNumber`/`carrier`); en checkout se selecciona el método de envío de la zona (`checkout.shippingMethod`) y se muestra la zona cotizada (`checkout.shippingZone`), con normalización automática si el método elegido deja de estar habilitado |
| TEXT-1 | Correcciones | 16 apariciones de `reemворот` (cirílico) en `payment.service.ts`, `circuit-breaker.service.ts`, `app.controller.ts` y `payment-proxy.controller.ts` sustituidas por *reembolso*; barrido `[\u0400-\u04FF]` limpio en `apps/`, `libs/` y `src/` |

**Resultado (Round 20)**: 739 tests frontend (0 fallos), 918 backend gateway (0 fallos, 5 omitidos preexistentes), 183 order-service y 84 payment-service (0 fallos); `tsc --noEmit` limpio en frontend, gateway, order-service y payment-service.

**Resultado (Round 21)**: cierre de la inconsistencia de dinero y de la recogida con cargo de envío — 743 tests frontend (0 fallos, +4) y 185 order-service (0 fallos, +2) con `tsc --noEmit` limpio en frontend y order-service.

### Round 22 — M8: roles y permisos (RBAC), invitaciones al panel y canales centralizados (08–11/11/2026)

| # | Área | Cambio |
|---|------|--------|
| RB-1 | **M8 — modelo de permisos** | Nuevas entidades `PermissionEntity` (tabla `permissions`, UNIQUE `module`+`action`, clave derivada `modulo:accion`) y `RoleEntity` (`roles` con `name` único, `displayName`, `isSystem`) con relación N:M sobre `role_permissions` (`role_id`/`permission_id`). Migración `CreateRolesYPermissions1785761000000` en la raíz `src/migrations/`: `CREATE TABLE IF NOT EXISTS` + seed idempotente (`ON CONFLICT DO NOTHING`) con **38 permisos** en 9 módulos (`productos`, `pedidos`, `usuarios`, `configuracion`, `auditoria`, `inventario`, `envios`, `cupones`, `resenas`) y **4 roles del sistema** (`admin`, `gestor_tienda`, `editor_contenido`, `solo_lectura`) con sus permisos |
| RB-2 | **M8 — RolesGuard** | `RolesGuard` (`backend/src/app/auth/roles.guard.ts`) resuelve en orden: bypass si el JWT trae `rol === 'admin'`, luego `@Roles(...)` y por último `@Permission(module, action)` contra `role_permissions` vía `RolesService.tienePermisos()` (caché en memoria de 60 s con invalidación al editar roles). Ante un error de consulta **deniega** (falla cerrada) indicando los permisos faltantes como `modulo:accion`. **30 endpoints del gateway** quedaron anotados con `@Permission` (roles 5, admin/users 12, orders 5, products 3, configuración 4, auditoría 1) y `POST /exchange-rates` del product-service pasó a `@Roles('admin')` (su `AppModule` registra `RoleEntity`, `PermissionEntity` y `User` + `RolesService` para el guard) |
| RB-3 | **M8 — API de roles** | `RolesController` en `/api/v1/admin/roles`: `GET` (roles con permisos), `GET /permisos` (catálogo de 38 permisos por módulo), `POST`, `PATCH /:id` y `DELETE /:id`, con `@Permission('usuarios', 'ver' \| 'editar')`. `RolesService.garantizarRolesDelSistema()` (`OnModuleInit`) recrea los roles del sistema de forma idempotente **sin bloquear el arranque** si algo falla; valida nombre `^[a-z][a-z0-9_]{2,49}$` y claves `^[a-z_]+:[a-z_]+$`. Los roles del sistema son inmutables y no se pueden eliminar si tienen usuarios asignados (`409`/`403` descriptivos) |
| IV-1 | **Invitaciones al panel (backend)** | `POST /api/v1/admin/users/invitar` → `AuthService.invitarUsuarioPanel()` valida el rol contra la tabla `roles` y crea el usuario **sin contraseña** (`bcrypt(randomUUID())`), `activo:false` y `activationToken` UUID con TTL de **72 h**; `GET /auth/invitacion` valida el token y `POST /auth/invitacion` (`{token, password}`, 5 req/min) aplica la política de contraseña fuerte y activa la cuenta. `POST /api/v1/admin/users/:id/reinvitar` emite un token nuevo. El evento se publica como `USER_INVITED` (`user.invited`) por Outbox |
| IV-2 | **Invitaciones — email y UI** | El `notification-service` suma una quinta suscripción a Redis Streams (`user.invited`) que envía el email *"Invitación al panel de administración"* con el enlace `${FRONTEND_URL}/invitacion?token=...` (dedupKey `user_invited:{userId}:{token}`). En el frontend: ruta pública `/invitacion` + `InvitacionComponent` (valida el token contra el backend antes de mostrar el formulario, pide contraseña + confirmación) y `AdminUsersComponent` con invitación/reenvío y selector de roles (`AdminService.obtenerRoles()`, con `ROLES_POR_DEFECTO` como fallback si la API falla) |
| EC-1 | **Canales centralizados** | Nuevo `EventChannels` en `libs/redis/src/channels.ts` (exportado por `@project/redis`): registro central de los **14 canales** de eventos. `auth.service.ts`, `inventory-sync.service.ts` y `notification-queue.service.ts` dejaron de usar literales de texto y pasaron a constantes tipadas (`EventChannel`) |
| AU-1 | **Auditoría** | `AuditInterceptor.ACCIONES_POR_RUTA` incorpora `aceptar_invitacion` (`POST /auth/invitacion`), `invitar_usuario`, `reenviar_invitacion`, `actualizar_rol`, `eliminar_rol` y `crear_rol` — respetando la regla de rutas específicas antes de las genéricas |
| FE-1 | **Frontend — acceso al panel** | `adminGuard` acepta los 4 roles del panel (`ROLES_DEL_PANEL` = `admin`, `gestor_tienda`, `editor_contenido`, `solo_lectura`) según el `rol` del usuario autenticado, en lugar de exigir únicamente `admin` |
| OB-3 | **Outbox** | `guardarTransaccional(qr, canal, payload)` inserta el mensaje dentro del **mismo QueryRunner** de la operación de negocio (all-or-nothing); la DLQ pasa a ser operable con `obtenerDeadLettered()`, `reintentarDeadLettered(id)`, el callback `onDLQ(cb)` (`OutboxDLQEvent`) y la columna `deadLetteredEn` |
| CFG-1 | **Migraciones de configuración** | `AddContactoToConfiguracionTienda1785760000000` crea `configuracion_tienda` si no existe y agrega `emailContacto`/`telefonoContacto`/`direccionContacto` (columnas camelCase entrecomilladas, idempotente); `SeedShippingZones1785744000000` siembra la zona nacional con las 16 provincias cuando `shipping_zones` está vacía |
| TST-1 | **Tests** | Nuevas specs: `roles.guard.spec.ts`, `roles.decorator.spec.ts`, `admin.guard.spec.ts`, `libs/outbox/src/outbox.service.spec.ts` (DLQ + `onDLQ`), `core/i18n/trans.pipe.spec.ts` y `translation.service.spec.ts`; ampliadas `auth.service.spec.ts`, `auth.controller.spec.ts`, `admin.service.spec.ts`, `admin-users.component.spec.ts`, `notification-queue.service.spec.ts` e `inventory-sync.service.spec.ts`. *Esta ronda no incluye conteo de tests: la suite completa no se ejecutó durante los cambios* |

### Round 23 — Localidades de envío: tarifa por pueblo (28–30/11/2026)

Las zonas provinciales (`shipping_zones`) se mantienen intactas; se añade un segundo nivel **localidad (pueblo)** que **sobrescribe la tarifa fija** solo cuando el checkout elige un pueblo configurado. El modelo es autónomo (sin FK a zona): la localidad guarda únicamente `provincia`, `municipio`, `nombre` y `tarifa_fija`; los métodos de envío y el umbral de envío gratis se heredan de la zona de la provincia.

| # | Área | Cambio |
|---|------|--------|
| SH-5 | **Localidades — modelo y cotización** | Nueva entidad `ShippingLocalidad` (tabla `shipping_localidades`) y `CotizacionEnvio.localidad`. `ShippingZonesService.cotizar(provincia, subtotal, pesoKg, municipio?)` resuelve en orden: **1)** localidad activa que coincida → aplica su `tarifa_fija`; **2)** zona provincial (lógica anterior: `tarifa_fija + tarifa_por_kg × peso`); **3)** sin coincidencia → costo 0. Cuando resuelve por localidad devuelve `zona` y `localidad` con el nombre del pueblo. El checkout envía el pueblo elegido en el campo `municipio`, por eso la comparación es contra `nombre` (con `municipio` como respaldo); todo normalizado (trim + minúsculas) |
| SH-6 | **Localidades — API** | `GET /envios/localidades?provincia=` público (solo activas, para poblar el selector) y `POST`/`PATCH`/`DELETE /envios/localidades` con `AdminGuard`. `GET /envios/zonas/cotizar` acepta el query param `municipio`. La re-cotización anti-tampering de `OrderProxyController.crear` lee también `direccionEnvio.municipio` y lo pasa a `cotizar` |
| SH-7 | **Localidades — checkout** | Al cambiar de provincia se consultan sus localidades: si hay, el formulario muestra un `<select>` **Pueblo** (con la tarifa de cada uno) en lugar del input de municipio y re-cotiza al cambiar; si no hay, el input de municipio libre queda **idéntico a antes**. Elegir un pueblo fija `direccionEnvio.municipio`, de modo que la orden y el gateway re-cotizan con el mismo destino. Fallback: sin pueblo seleccionado o sin coincidencia se usa la tarifa de la zona provincial |
| SH-8 | **Localidades — admin** | `AdminShippingZonesComponent` (`/admin/shipping-zones`) pasa a tener dos pestañas: **Zonas** (sin cambios) y **Localidades** con CRUD de provincia, municipio, pueblo, tarifa y activo (`AdminService.obtener/crear/actualizar/eliminarLocalidadEnvio`) |
| SH-9 | **Localidades — migraciones** | `CreateShippingLocalidades1785900000000` (tabla + índice por provincia) y `SeedShippingLocalidadesIslaJuventud1785901000000` (26 pueblos de Isla de la Juventud, tarifa inicial 350.00 CUP = la de la zona nacional, activos, idempotente). Ambas **ejecutadas**. Incidencia: el seed falló con `42P08` (*tipos inconsistentes para `$1`: text vs varchar*); se corrigió con casts explícitos (`$1::text`, `$3::numeric`) |
| TST-2 | **Localidades — tests** | Ampliados `shipping-zones.service.spec.ts` (resolución por pueblo, umbral heredado, fallback a zona, normalización), `order-proxy.controller.spec.ts` (municipio en la re-cotización), `shipping.service.spec.ts` (`obtenerLocalidades` + query param), `cart.service.spec.ts` y `admin-shipping-zones.component.spec.ts` (pestaña + CRUD). El caso *«HttpParams es inmutable»* destapó que `municipio` no se enviaba: corregido con reasignación (`params = params.set(...)`) |

**Resultado (Round 23)**: 779 tests frontend (0 fallos, 75 suites) y 1023 backend (0 fallos, 5 omitidos preexistentes); `nx build` de frontend y backend limpio; `tsc -p tsconfig.migration.json --noEmit` limpio. ESLint sigue con errores preexistentes del proyecto; los archivos tocados no añaden errores nuevos.

### Round 24 — QR estático de EnZona (04/12/2026)

Nuevo método de pago `enzona_qr_statico`: el cliente escanea el QR fijo del comercio e introduce el monto. Reutiliza la verificación/finalización del flujo Wallet y el patrón del QR dinámico.

| # | Área | Cambio |
|---|------|--------|
| QR-1 | **SDK EnZona** | `obtenerQRComercio()` (`GET /payments/vendor/code`, configurable a POST con `ENZONA_STATIC_QR_METHOD`) + breaker `enzonaQRComercio`; respuesta normalizada (`qrCodeData`, `qrImageUrl`, `vendorIdentityCode`) |
| QR-2 | **Creación del pago** | `PaymentService.crearPagoQRStatico()`: QR cacheado 24 h en Redis, `Payment` en `pending_verification`, Odoo `payment.transaction` (`order_<id>`), Outbox `payment.created`, idempotencia |
| QR-3 | **Webhook** | `esWebhookQRStatico()` + `resolverPagoQRStatico()`: correlación por monto + moneda + ventana, claim atómico anti-duplicados; verificación Wallet y `finalizar()` compartido |
| QR-4 | **Conciliación** | Tabla `static_qr_payments` + `StaticQrPaymentService` (registrar/listar/asignar/ignorar) y cron cada 5 min contra `GET /payments` (1504/1505); el QR estático se excluye del auto-fallido a los 60 min |
| QR-5 | **Frontend** | Método en el wizard de checkout; `CheckoutQrService` sin countdown en modo estático y soporte de `qrImageUrl`; panel `/admin/qr-estatico` con QR imprimible, bandeja e historial |
| QR-6 | **Migraciones** | `CreateStaticQrPayments1785911000000` (tabla + 5 índices) y `AddTrackingSequence1785910200000` (secuencia + índice único de guías) — **ambas ejecutadas** (#20 y #21) |
| TST-4 | **Tests** | 121 payment-service, 14 enzona-sdk, 1107 gateway y 797 frontend; builds de payment-service, gateway y frontend limpios |

**Resultado (Round 24)**: 121/121 tests de payment-service, 14/14 del SDK, 1107/1107 del gateway y 797/797 del frontend; `nx build` de los tres proyectos correcto; migraciones #20 y #21 aplicadas y verificadas en la BD. Queda **pendiente de validar en sandbox** la semántica real de `/payments/vendor/code` (verbo y monto libre) y el `transaction_code` del webhook (hoy 1504/1505).

### Round 25 — Pestaña Análisis: comparativas e indicadores (05/12/2026)

Nueva pestaña **Análisis** (`/admin/analisis`, grupo *Ventas*) con sub-pestañas internas **Comparativas · Clientes · Cupones · Pagos · Stock**, insights automáticos, exportación CSV por bloque y snapshots de KPIs. La pestaña *Estadísticas* (`/admin/stats`) y el embudo de conversión (`/analytics/event`) se mantienen intactos.

| # | Área | Cambio |
|---|------|--------|
| AN-1 | **Coste por producto** | `Product` suma `costo` (`cost_price`, numeric 12,2, default 0) con **`select: false`** para no filtrar el coste al catálogo público ni a la caché Redis; `OdooSyncService` pide `standard_price` a Odoo y lo upserta (`costo` añadido a `orUpdate`). Un coste `0` marca la fila como «sin coste» y la excluye de los totales de margen |
| AN-2 | **API de análisis (order-service)** | Nuevo `AnalyticsController` (`/api/v1/analytics`) + `AnalyticsService` (SQL crudo sobre la BD compartida): `comparison` (actual vs período anterior vs mismo período del año anterior, series diaria/mensual, desglose por localidad/método/categoría/producto y margen por categoría), `customers` (nuevos/recurrentes, tasa de recompra, cohortes mensuales, top clientes LTV, clientes en riesgo 60–180 d), `coupons`, `payments` (estado/método, confirmación media, QR estático), `stock` (rotación, cobertura, valor a precio/coste, sin ventas, margen) e `insights` (reglas server-side) |
| AN-3 | **Snapshots de KPIs** | Entidad `AnalyticsSnapshot` (tabla `analytics_snapshots`) con `POST`/`GET`/`GET/:id`/`DELETE /analytics/snapshots`; guardan `etiqueta`, `dias`, `desde`, `hasta` y los KPIs en `jsonb` para comparar contra un momento anterior |
| AN-4 | **Proxy del gateway** | `AnalyticsAdminController` (`/api/v1/analytics`, `JwtAuthGuard` + `RolesGuard`) reenvía a order-service: lecturas con `@Roles('admin','gestor_tienda','solo_lectura')` (protege la PII de clientes) y snapshots con `@Roles('admin','gestor_tienda')`. Convive con el `POST /analytics/event` público del embudo |
| AN-5 | **Frontend — pestaña Análisis** | `AdminAnalisisComponent` (`/admin/analisis`) standalone con sub-pestañas, período 7/30/90 días, gráficos Chart.js (línea diaria actual vs anterior, barras mensual actual vs año anterior), KPI cards con variación vs período anterior y vs año anterior, panel de insights con enlace a la sección, tablas de desglose, exportación CSV por bloque y bloque de snapshots (guardar/listar/eliminar). `AdminAnalisisService` centraliza las llamadas. Entrada añadida en el sidebar y claves i18n `admin.analisis.*` |
| AN-6 | **Migraciones** | `AddProductCostPrice1785912000000` (columna `cost_price`) y `CreateAnalyticsSnapshots1785912001000` (tabla + índice) en la raíz `src/migrations/` — **ambas ejecutadas** (#22 y #23) |
| TST-5 | **Tests** | Nuevas specs `analytics.service.spec.ts` y `analytics.controller.spec.ts` (order-service), `analytics-admin.controller.spec.ts` (gateway) y `admin-analisis.component.spec.ts` (frontend) |

**Resultado (Round 25)**: 801/801 tests frontend, 1135/1135 del gateway (5 omitidos preexistentes), 236/236 de order-service y 557/557 de product-service (4 omitidos preexistentes); `nx build` de order-service, product-service, gateway y frontend limpio; migraciones #22 y #23 aplicadas y confirmadas en la BD.

### Round 26 — Duplicar un pedido para pagarlo después (07/12/2026)

Un pedido que no se paga no se puede «retomar» al día siguiente: la orden en `draft` se cancela a los 30 min (`cancelarOrdenesEstancadas`) y la `confirmed` cae cuando el pago `pending` pasa a `failed` a los 60 min (`PaymentPollingService`, `payment.failed` → saga cancela orden y libera stock). Además el cliente no tenía ninguna acción para volver a pagar. Se añade **«Duplicar y pagar»**: recrea el pedido completo en el checkout sin reescribir nada y sin retener inventario entre días.

| # | Área | Cambio |
|---|------|--------|
| DP-1 | **Frontend — detalle de la orden** | Botón **🔁 Duplicar y pagar** en `OrderDetailComponent`; si el carrito ya tiene artículos se abre un modal de confirmación porque su contenido se reemplaza. Navega a `/checkout?duplicar=<ordenId>` |
| DP-2 | **Frontend — precarga del checkout** | `CheckoutComponent` implementa `OnInit`: `precargarDesdeOrden()` obtiene la orden, reemplaza el carrito (`vaciar()` + `agregar()`), restaura dirección (incl. destinatario, CI y teléfono), tipo de envío, punto de recogida, método de pago, notas y moneda, y salta al paso **Pago** si el formulario quedó válido (si no, permanece en **Envío**). El parámetro `duplicar` se elimina del URL para que un refresco no vuelva a vaciar el carrito |
| DP-3 | **Precios y moneda** | El carrito trabaja en CUP: los precios guardados se reconvierten desde la moneda de la orden con `ExchangeRateService.convertirSync()` y se restaura la moneda seleccionada. Se mantiene el criterio de «Re-ordenar»: se usan los precios históricos del pedido, y stock y totales se revalidan al confirmar |
| DP-4 | **Modelo de datos** | `IOrden` incorpora `notas` (la entidad ya la devolvía; faltaba en el tipo del frontend) |
| DP-5 | **i18n** | Claves `orders.detail.duplicate*` (botón y modal) y `checkout.duplicateLoaded` / `checkout.duplicateError` en `es-cu.ts` |
| DP-6 | **Tests** | `checkout.component.spec.ts`: 4 casos de `precargarDesdeOrden()` (sin parámetro, precarga completa, limpieza del URL, orden sin artículos); `order-detail.component.spec.ts`: modal con carrito lleno y navegación con carrito vacío |

**Resultado (Round 26)**: 811/811 tests del frontend (78 suites) y `nx build` del frontend limpio; sin cambios de backend ni migraciones. `nx lint` sigue reportando los 156 errores preexistentes del proyecto (labels del checkout, `prefer-inject`, pipes), ninguno nuevo en los archivos tocados.

### Round 27 — Auditoría de producción: C1–C4 resueltos y lint en backend (11/12/2026)

Cierre de los cuatro hallazgos críticos de [`2026-12-10-auditoria-refactor-produccion.md`](../../docs/informes/2026-12-10-auditoria-refactor-produccion.md).

| # | Área | Cambio |
|---|------|--------|
| AUD-1 | **C1 — bundle del frontend** | Eliminado `enzonaPublicKey` (usaba `process.env`) de `environment.prod.ts` y `environment.ts`. El chunk del navegador ya no contiene `process.env` y el cliente hidrata |
| AUD-2 | **C2 — logging de payment-service** | Eliminado `logging.utils.ts` y sus 37 llamadas a `logToConsoleAndFile`/`console.log`; los logs pasan por `JsonLoggerService` y no registran firma HMAC, body crudo, DTO completo ni metadata. Test de regresión en `payment.service.spec.ts` |
| AUD-3 | **C3 — notify_url** | `EnvValidatorService.validarWebhookPago()` exige `PAYMENT_WEBHOOK_URL` pública (http/https, sin localhost/loopback/`*.local`) salvo `ENZONA_MOCK=true` y `NODE_ENV !== 'production'`. Nuevo proyecto Nx `env-validator` para ejecutar sus specs (2 suites / 34 tests) |
| AUD-4 | **C4 — lint** | Target `lint` en los 6 proyectos backend (con `lintFilePatterns` en gateway y product-service para no lintar proyectos anidados); corregidos los errores pendientes de backend y frontend; allowlist de alias `@project/**`/`@app-modules/**` en `eslint.config.mjs` |
| AUD-5 | **Despliegue** | `PAYMENT_WEBHOOK_URL` en `.env.staging`, `.env.production`, `k8s/configmap.yaml`, `docker-compose.yml` y job e2e del CI; credenciales de EnZona copiadas a los `.env` y al Secret de k8s (incluidos `CONSUMER_KEY`/`CONSUMER_SECRET`) |
| AUD-6 | **QR estático** | Desactivado en los entornos de despliegue (`ENZONA_STATIC_QR_ENABLED=false`) al no existir `ENZONA_FUNDING_SOURCE_UUID`; staging queda con `ENZONA_BASE_URL=https://apisandbox.enzona.net` y `ENZONA_MOCK=true` |

**Resultado (Round 27)**: `nx run-many --target=lint --all` → **9/9 proyectos con 0 errores**; 811/811 tests del frontend, 127/127 de payment-service, 34/34 de env-validator y el resto de backends en verde; builds de producción 6/6 y bundle del navegador sin `process.env`. Ningún servicio reiniciado (los cambios de entorno aplican en el próximo despliegue).

### Round 28 — Auditoría A7/A8: validación de entorno y umbrales de cobertura (11/12/2026)

| # | Área | Cambio |
|---|------|--------|
| AUD-7 | **A7 — `EnvValidatorService`** | `DB_HOST` y `REDIS_HOST` obligatorios en todos los entornos; `CORS_ORIGINS` y las URLs internas (`PRODUCT/ORDER/PAYMENT/INVENTORY/NOTIFICATION_SERVICE_URL`) obligatorias con `NODE_ENV=production` para el gateway e `inventory-service` según corresponda. Validación de formato `http(s)` y de cada origen CORS; los valores en blanco cuentan como ausentes. Specs del validador: 44 en verde |
| AUD-8 | **A8 — Cobertura** | `coverageThreshold` global en los 10 proyectos con tests, ~2 puntos por debajo de la cobertura medida (ratchet). El job `test` de CI ejecuta `nx run-many --target=test --all --coverage`, por lo que un retroceso rompe el pipeline. Corregido un test de `JsonLoggerService` que fallaba porque Nx arranca Jest con `FORCE_COLOR=1` |

**Resultado (Round 28)**: 10/10 proyectos con tests y umbrales de cobertura en verde (`--coverage`); `lint` de `env-validator` y `observability` en verde. No se modificaron endpoints, DTOs ni comportamiento funcional.

---

## 📋 Documentación de Seguridad

| Documento | Ubicación | Descripción |
|-----------|-----------|-------------|
| Seguridad general | [`docs/operacion/SECURITY.md`](../../docs/operacion/SECURITY.md) | PCI DSS tokenización, MFA obligatorio, rotación JWT, eventos SIEM, backups/DR, TLS termination |
| Cumplimiento PCI DSS | [`docs/operacion/PCI-DSS-COMPLIANCE.md`](../../docs/operacion/PCI-DSS-COMPLIANCE.md) | SAQ A elegibilidad, arquitectura de pagos, 12 requisitos mapeados, tokenización, garantía cero datos de tarjeta |
| Plan de Respuesta a Incidentes | [`docs/operacion/INCIDENT_RESPONSE.md`](../../docs/operacion/INCIDENT_RESPONSE.md) | 11 playbooks, CSIRT, clasificación de severidad, runbooks ×7 servicios, métricas MTTD/MTTC/MTTR, anexos |

> 📚 **Índice completo:** [`docs/README.md`](../../docs/README.md) — incluye runbooks
> ([`RUNBOOKS.md`](../../docs/operacion/RUNBOOKS.md)),
> [reintentos y DLQ](../../docs/operacion/REINTENTOS_Y_DLQ.md),
> [conciliación EnZona](../../docs/operacion/CONCILIACION_ENZONA.md),
> [backup y restauración](../../docs/operacion/BACKUP_RESTORE.md),
> [observabilidad](../../docs/operacion/OBSERVABILIDAD.md),
> [ADR de arquitectura](../../docs/decisiones/README.md) e
> [informes históricos](../../docs/informes/).

---

**Última actualización**: 19 de diciembre de 2026
**Versión**: 25.0.0
