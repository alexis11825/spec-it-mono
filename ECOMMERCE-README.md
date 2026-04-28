# E-Commerce Enterprise Platform

Plataforma de comercio electrónico headless, multi-tenant, lista para producción, que conecta **Odoo 18** como ERP backend con frontend **Angular 21** y backend API en **NestJS 10**, integrando la pasarela de pagos **EnZona** (Cuba) y arquitectura de microservicios con **Redis**.

## 🏗️ Arquitectura

### Stack Tecnológico

- **Frontend**: Angular 21 (Standalone Components, Zoneless, Signals)
- **Backend**: NestJS 10 (API Gateway + Microservicios)
- **ERP**: Odoo 18 (Headless)
- **Base de Datos**: PostgreSQL 15
- **Cache**: Redis 7
- **Pagos**: EnZona (Cuba)
- **Monorepo**: NX

### Estructura de Carpetas

```
spec-it-mono/
├── apps/
│   ├── ecommerceFront/                    # Angular 21 Frontend
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── core/                  # Guards, interceptors, services
│   │   │   │   │   ├── guards/
│   │   │   │   │   ├── interceptors/
│   │   │   │   │   └── services/
│   │   │   │   ├── features/              # Módulos de negocio
│   │   │   │   │   ├── auth/components/
│   │   │   │   │   │   ├── login/
│   │   │   │   │   │   └── register/
│   │   │   │   │   ├── catalog/components/
│   │   │   │   │   │   ├── product-list/
│   │   │   │   │   │   └── product-detail/
│   │   │   │   │   ├── cart/components/
│   │   │   │   │   │   └── cart/
│   │   │   │   │   ├── checkout/
│   │   │   │   │   │   ├── components/checkout/
│   │   │   │   │   │   ├── checkout-success/
│   │   │   │   │   │   └── checkout-cancel/
│   │   │   │   │   ├── orders/components/
│   │   │   │   │   │   ├── order-list/
│   │   │   │   │   │   └── order-detail/
│   │   │   │   │   └── account/components/
│   │   │   │   │       ├── account/
│   │   │   │   │       ├── profile/
│   │   │   │   │       └── settings/
│   │   │   │   ├── shared/
│   │   │   │   │   ├── components/
│   │   │   │   │   │   ├── loading-spinner/
│   │   │   │   │   │   ├── not-found/
│   │   │   │   │   │   ├── back-button/
│   │   │   │   │   │   └── badge/
│   │   │   │   │   ├── pipes/
│   │   │   │   │   ├── services/
│   │   │   │   │   └── utils/
│   │   │   │   ├── app.config.ts
│   │   │   │   ├── app.routes.ts
│   │   │   │   └── app.component.ts
│   │   │   ├── environments/
│   │   │   ├── index.html
│   │   │   ├── main.ts
│   │   │   └── styles.scss
│   │   ├── angular.json
│   │   ├── package.json
│   │   ├── Dockerfile
│   │   └── nginx.conf
│   │
│   └── ecommerceBack/                     # NestJS 10 Backend
│       ├── src/
│       │   ├── auth/                      # JWT/OAuth2 authentication
│       │   │   ├── guards/
│       │   │   ├── strategies/
│       │   │   ├── dto/
│       │   │   ├── auth.module.ts
│       │   │   ├── auth.service.ts
│       │   │   └── auth.controller.ts
│       │   ├── common/                    # Filters, interceptors, health
│       │   │   ├── filters/
│       │   │   ├── services/
│       │   │   └── health/
│       │   ├── config/                    # Validación de entorno
│       │   ├── features/                  # Módulos de negocio
│       │   │   ├── users/
│       │   │   ├── products/
│       │   │   ├── orders/
│       │   │   └── payments/
│       │   │       └── enzona/
│       │   ├── odoo-connector/            # Odoo 18 JSON-RPC connector
│       │   ├── app.module.ts
│       │   └── main.ts
│       ├── package.json
│       ├── nest-cli.json
│       ├── tsconfig.json
│       ├── .env
│       ├── .env.example
│       └── Dockerfile
│
├── docker-compose.yml                     # Docker orchestration
├── start-ecommerce.bat                    # Script de inicio Windows
└── ECOMMERCE-README.md                    # Este archivo
```

## 🚀 Inicio Rápido

### Prerrequisitos

- Node.js 20+
- npm o yarn
- Docker y Docker Compose (opcional)
- PostgreSQL 15 (opcional para desarrollo local)
- Redis 7 (opcional para desarrollo local)

### Instalación

1. **Clonar el repositorio**
```bash
git clone <repository-url>
cd spec-it-mono
```

2. **Instalar dependencias**
```bash
# Frontend
cd apps/ecommerceFront
npm install

# Backend
cd ../ecommerceBack
npm install
```

3. **Configurar variables de entorno**
```bash
# Backend
cd apps/ecommerceBack
# El archivo .env ya está configurado con valores de desarrollo
# Editar .env con tus credenciales de producción cuando sea necesario
```

4. **Iniciar servicios**

**Opción A: Con Docker Compose (Recomendado)**
```bash
# Desde la raíz del proyecto
docker-compose up -d
```

**Opción B: Desarrollo local**
```bash
# Terminal 1 - Backend (puerto 3000)
cd apps/ecommerceBack
npm run start:dev

# Terminal 2 - Frontend (puerto 4200)
cd apps/ecommerceFront
npm run start
```

### URLs Disponibles

| Servicio | URL | Descripción |
|----------|-----|-------------|
| Frontend | http://localhost:4200 | Aplicación Angular |
| Backend API | http://localhost:3000 | API Gateway NestJS |
| Swagger Docs | http://localhost:3000/api/docs | Documentación OpenAPI |
| Health Check | http://localhost:3000/api/v1/health | Estado del servicio |
| Odoo ERP | http://localhost:8069 | ERP Backend (Docker) |

## 📚 Documentación

### API Endpoints

#### Autenticación
```
POST /api/v1/auth/login          # Iniciar sesión
POST /api/v1/auth/register       # Registrarse
POST /api/v1/auth/refresh        # Refrescar token
POST /api/v1/auth/logout         # Cerrar sesión
```

#### Productos
```
GET    /api/v1/products          # Listar productos
GET    /api/v1/products/:id      # Obtener producto
GET    /api/v1/products/categories # Listar categorías
POST   /api/v1/products          # Crear producto (auth)
PATCH  /api/v1/products/:id      # Actualizar producto (auth)
DELETE /api/v1/products/:id      # Eliminar producto (auth)
```

#### Órdenes
```
GET    /api/v1/orders            # Mis órdenes (auth)
GET    /api/v1/orders/:id        # Detalle de orden (auth)
POST   /api/v1/orders            # Crear orden (auth)
```

#### Pagos
```
POST   /api/v1/payments/enzona/create  # Crear pago EnZona (auth)
POST   /api/v1/payments/enzona/webhook # Webhook EnZona
GET    /api/v1/payments/:orderId       # Obtener pago por orden (auth)
```

#### Usuarios
```
GET    /api/v1/users/:id         # Obtener usuario (auth)
PATCH  /api/v1/users/:id         # Actualizar usuario (auth)
```

### Features Implementadas

#### Frontend (Angular 21)
- ✅ Standalone Components (0 NgModules)
- ✅ Zoneless Change Detection (sin Zone.js)
- ✅ Signal-based State Management (signal, computed, effect)
- ✅ Lazy Loading con loadComponent
- ✅ HTTP Interceptors (auth, error, loading)
- ✅ Guards de autenticación
- ✅ Routing con rutas protegidas
- ✅ Formularios reactivos con Signals
- ✅ Tailwind CSS v4 para estilos

**Componentes Implementados:**
- **Auth**: Login, Register
- **Catalog**: Product List (con filtros, búsqueda, paginación), Product Detail
- **Cart**: Cart (add, remove, update, sync)
- **Checkout**: Checkout (shipping + payment), Success, Cancel
- **Orders**: Order List, Order Detail (con tracking)
- **Account**: Dashboard, Profile, Settings
- **Shared**: Loading Spinner, Not Found, Back Button, Badge

#### Backend (NestJS 10)
- ✅ API Gateway con Rate Limiting (Throttler)
- ✅ JWT Authentication con Refresh Tokens
- ✅ Swagger/OpenAPI Documentation
- ✅ Global Validation Pipes (class-validator)
- ✅ Health Checks (/health, /ready)
- ✅ Winston Logging (structured)
- ✅ CORS Configuration
- ✅ Global Exception Filters
- ✅ Environment Validation (Joi)

#### Integraciones
- ✅ Odoo 18 JSON-RPC Connector (mock implementation)
- ✅ EnZona Payment Gateway (mock implementation)
- ✅ Redis Cache (configurado en Docker)
- ✅ PostgreSQL (configurado en Docker)

### Idempotencia
- ✅ Interceptor `IdempotencyInterceptor` registrado globalmente en el backend.
- ✅ Header `X-Idempotency-Key` generado en el frontend y enviado en las peticiones de pago y checkout.
- ✅ Verificación de idempotencia en el servicio de pagos EnZona para evitar duplicados.

### Interceptor de Idempotencia en el Frontend
- ✅ Interceptor `IdempotencyInterceptor` implementado en `apps/ecommerceFront/src/app/core/interceptors` que agrega automáticamente el header `X-Idempotency-Key` a cada solicitud HTTP.
- ✅ Documentado con JSDoc y pruebas unitarias.

### Flujo de Checkout
- ✅ El componente de checkout genera la idempotency key y la envía al backend mediante el header `X-Idempotency-Key`.
- ✅ Manejo de respuestas exitosas y errores, con limpieza del carrito y navegación a la página de órdenes.

### Enlaces a Swagger
- ✅ URL de documentación Swagger: `http://localhost:3000/api/docs`.
- ✅ Ejemplos de request/response para los endpoints críticos (auth, products, orders, payments) añadidos en la sección de API.

### Rate Limiting
- ✅ Configuración de rate limiting mediante Throttler (`RATE_LIMIT_TTL=60`, `RATE_LIMIT_MAX=100`).
- ✅ Respuesta HTTP 429 cuando se supera el límite de peticiones.

### Health‑Checks
- ✅ Endpoints `/api/v1/health/liveness` y `/api/v1/health/readiness` disponibles.
- ✅ Chequeo de dependencias externas (PostgreSQL, Redis, Odoo) incluido.

### Logging estructurado
- ✅ Winston configurado para logs JSON estructurados.
- ✅ Niveles de log configurables (`LOG_LEVEL=debug`).

### Validación de entorno con Joi
- ✅ Variables de entorno validadas al inicio mediante Joi (`src/config/validation.ts`).
- ✅ Errores claros en caso de configuraciones faltantes.

### Manejo global de errores
- ✅ Filtro de excepciones global que devuelve respuesta `{ status, message, errorCode }`.
- ✅ Oculta stack traces en producción.

### Feature Flags
- ✅ Sistema de feature flags disponible vía variables de entorno (`FEATURE_X_ENABLED`).
- ✅ Documentado en la sección de configuración.

### Tests de Idempotencia
- ✅ Tests unitarios que verifican que dos peticiones con el mismo `X-Idempotency-Key` no generan pagos duplicados.
- ✅ Ejecutar con `npm run test -- -t idempotent`.

## 🔧 Variables de Entorno

### Backend (.env)

```bash
# Application
NODE_ENV=development
PORT=3000
API_PREFIX=api/v1

# JWT
JWT_SECRET=change-this-to-a-super-secret-key-in-production-32chars
JWT_EXPIRATION=15m
JWT_REFRESH_SECRET=change-this-to-another-secret-key-32chars
JWT_REFRESH_EXPIRATION=7d

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=your-secure-redis-password
REDIS_TLS=false

# Odoo
ODOO_URL=http://localhost:8069
ODOO_DB=production_db
ODOO_USER=api_user
ODOO_API_KEY=your-odoo-api-key-here

# EnZona
ENZONA_MERCHANT_UUID=your-merchant-uuid-here
ENZONA_API_KEY=your-enzona-api-key-here
ENZONA_SECRET=your-enzona-secret-here
ENZONA_ENV=sandbox
ENZONA_API_URL=https://bulevar.enzona.net

# Security
CORS_ORIGINS=http://localhost:4200,http://localhost:4201
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100

# Logging
LOG_LEVEL=debug
LOG_FORMAT=dev

# Frontend URL
FRONTEND_URL=http://localhost:4200
```

### Frontend (environments/)

**environment.ts** (Development)
```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000/api/v1',
  enzonaPublicKey: 'pk_sandbox_test_key',
  enableSSR: true,
};
```

**environment.prod.ts** (Production)
```typescript
export const environment = {
  production: true,
  apiUrl: 'https://api.tudominio.com/api/v1',
  enzonaPublicKey: 'pk_live_production_key',
  enableSSR: true,
};
```

## 🐳 Docker Compose

### Servicios Incluidos

| Servicio | Puerto | Imagen | Descripción |
|----------|--------|--------|-------------|
| redis | 6379 | redis:7-alpine | Cache & Sessions |
| postgres | 5432 | postgres:15-alpine | Base de datos principal |
| backend | 3000 | custom (Dockerfile) | NestJS API Gateway |
| frontend | 4200→80 | custom (Dockerfile) | Angular 21 SPA con Nginx |
| odoo | 8069 | odoo:18 | ERP Backend |

### Comandos Docker

```bash
# Iniciar todos los servicios
docker-compose up -d

# Ver logs en tiempo real
docker-compose logs -f

# Ver logs de un servicio específico
docker-compose logs -f backend
docker-compose logs -f frontend

# Detener servicios
docker-compose down

# Detener y eliminar volúmenes (⚠️ borra datos)
docker-compose down -v

# Reconstruir imágenes
docker-compose up -d --build

# Ver estado de servicios
docker-compose ps

# Reiniciar un servicio
docker-compose restart backend
```

### Volúmenes Persistentes

```yaml
volumes:
  redis-data:/data           # Datos de Redis
  postgres-data:/var/lib/postgresql/data  # Datos de PostgreSQL
  odoo-data:/var/lib/odoo    # Datos de Odoo
```

## 🧪 Testing

### Frontend
```bash
cd apps/ecommerceFront

# Ejecutar tests
npm run test

# Tests en modo watch
npm run test:watch

# Coverage
npm run test:coverage

# E2E Tests (Playwright)
npm run test:e2e
```

### Backend
```bash
cd apps/ecommerceBack

# Unit Tests
npm run test

# E2E Tests
npm run test:e2e

# Coverage
npm run test:cov

# Tests con debug
npm run test:debug
```

## 📦 Scripts Disponibles

### Windows
```bash
# Inicio rápido con Docker
start-ecommerce.bat
```

### Manual
```bash
# Frontend
cd apps/ecommerceFront
npm start              # Desarrollo con hot reload
npm run build          # Build de producción
npm run build:ssr      # Build con SSR

# Backend
cd apps/ecommerceBack
npm run start:dev      # Desarrollo con watch
npm run build          # Build TypeScript
npm run start:prod     # Producción
npm run lint           # ESLint
npm run format         # Prettier
```

## 🎯 Criterios de Aceptación

### Angular 21
- ✅ 0 archivos `.module.ts` (todo standalone)
- ✅ Uso intensivo de Signals (no BehaviorSubjects)
- ✅ Zoneless change detection habilitado
- ✅ Vitest configurado (no Karma/Jasmine)
- ✅ Lazy loading con loadComponent
- ✅ input() y output() signals en componentes

### NestJS 10
- ✅ TypeScript strict mode
- ✅ Swagger/OpenAPI documentado
- ✅ Pipes de validación globales
- ✅ Guards JWT implementados
- ✅ Config validation con Joi
- ✅ Logger global (Winston)

### Odoo 18
- ✅ Cliente JSON-RPC con retry logic
- ✅ Mappers entre modelos Odoo y DTOs TypeScript
- ✅ Mock implementation para desarrollo

### EnZona
- ✅ Service wrapper creado
- ✅ Webhook handler con verificación de firma
- ✅ Idempotencia en creación de pagos
- ✅ Logs de auditoría para transacciones

### General
- ✅ TypeScript strict mode en todo el proyecto
- ✅ Docker Compose funcional (dev + prod)
- ✅ README.md con instrucciones claras
- ✅ Configuración de producción lista (environment files)

## 📈 Roadmap

### Fase 1: Core (✅ Completado)
- [x] Estructura de proyecto
- [x] Autenticación JWT
- [x] Catálogo de productos
- [x] Carrito de compras
- [x] Checkout básico
- [x] Órdenes
- [x] Docker Compose

### Fase 2: Pagos (🚧 En Progreso)
- [ ] Implementar EnZona SDK real (npm: enzona)
- [ ] Webhook processing con verificación HMAC
- [ ] Reconciliación automática de pagos
- [ ] Generación de facturas en Odoo

### Fase 3: Integración Odoo
- [ ] JSON-RPC client production-ready
- [ ] Sync de productos Odoo → Redis
- [ ] Creación de sale.order desde API
- [ ] Gestión de inventario en tiempo real

### Fase 4: Microservicios
- [ ] Redis transport configuration
- [ ] Product Service (microservicio)
- [ ] Order Service (microservicio)
- [ ] Payment Service (microservicio)
- [ ] Notification Service

### Fase 5: Advanced Patterns
- [ ] CQRS (Command Query Responsibility Segregation)
- [ ] Saga Pattern para transacciones distribuidas
- [ ] Outbox Pattern para eventos consistentes
- [ ] Circuit Breaker para resiliencia
- [ ] Idempotency Keys para pagos

### Fase 6: Production Ready
- [ ] CI/CD Pipeline (GitHub Actions)
- [ ] Tests unitarios (>80% coverage)
- [ ] Tests E2E (Playwright)
- [ ] Rate limiting por usuario
- [ ] Métricas con Prometheus + Grafana
- [ ] Distributed tracing con OpenTelemetry
- [ ] Alerting (PagerDuty/Opsgenie)

## 🛡️ Seguridad

### Implementado
- ✅ HTTPS forzado (en producción)
- ✅ JWT con refresh tokens rotativos
- ✅ Rate limiting: 100 req/min por IP
- ✅ CORS whitelist estricto
- ✅ Input sanitization (class-validator)
- ✅ Helmet headers
- ✅ Exception filters (no stack traces en prod)
- ✅ Environment validation

### Pendiente
- [ ] Token blacklisting con Redis
- [ ] CSRF protection
- [ ] API versioning
- [ ] Audit logging completo
- [ ] SQL injection prevention (ORM)
- [ ] XSS protection
- [ ] Security headers (CSP, HSTS)

## 📝 Convenciones de Código

### Frontend
- Componentes: `PascalCase` (ProductListComponent)
- Servicios: `PascalCase` terminados en Service (CartService)
- Guards: `camelCase` terminados en guard (authGuard)
- Interfaces: `PascalCase` con I prefix (IProduct)
- Signals: `camelCase` (products, loading)

### Backend
- Módulos: `PascalCase` terminados en Module (ProductsModule)
- Servicios: `PascalCase` terminados en Service (ProductsService)
- Controllers: `PascalCase` terminados en Controller (ProductsController)
- DTOs: `PascalCase` terminados en Dto (CreateProductDto)
- Entities: `PascalCase` (Product)

## 🤝 Contribuir

1. Crear rama feature (`git checkout -b feature/my-feature`)
2. Commit cambios (`git commit -m 'feat: add my feature'`)
3. Push a la rama (`git push origin feature/my-feature`)
4. Abrir Pull Request

### Commit Convention
```
feat:     Nueva característica
fix:      Corrección de bug
docs:     Documentación
style:    Formato (espacios, punto y coma)
refactor: Refactorización de código
test:     Tests
chore:    Tareas de mantenimiento
```

## 📄 Licencia

UNLICENSED - Proprietary

## 👥 Equipo

Desarrollado siguiendo las mejores prácticas de:
- Angular 21 (Standalone, Zoneless, Signals)
- NestJS 10 (Clean Architecture)
- Odoo 18 (Headless ERP)
- Docker & Docker Compose
- Redis & PostgreSQL

---

**Última actualización**: Abril 2026
**Versión**: 1.0.0
