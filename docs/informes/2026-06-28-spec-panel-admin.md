# 📋 Especificación — Panel Administrativo (Ruta `/admin`)

> **Decisión arquitectónica:** El panel admin es una feature más del frontend existente, accesible via `/admin` con lazy loading. No es una app separada.
> **Fecha:** 28-Jun-2026

---

## 1. Arquitectura

### Frontend

```
apps/ecommerce-enterprise/frontend/src/app/features/admin/
├── admin.routes.ts                    ← Rutas lazy del módulo admin
├── admin.component.ts                 ← Layout del panel (sidebar + content)
├── dashboard/
│   └── admin-dashboard.component.ts   ← Métricas generales
├── products/
│   ├── admin-products.component.ts    ← Lista CRUD de productos
│   └── admin-product-form.component.ts ← Formulario crear/editar producto
├── inventory/
│   ├── admin-inventory.component.ts   ← Vista de stock por producto
│   └── admin-inventory-adjust.component.ts ← Ajuste manual de stock
├── orders/
│   ├── admin-orders.component.ts      ← Todas las órdenes con filtros
│   └── admin-order-detail.component.ts ← Detalle con cambio de estado
├── users/
│   ├── admin-users.component.ts       ← Lista de usuarios
│   └── admin-user-detail.component.ts ← Detalle + cambio de rol
├── payments/
│   ├── admin-payments.component.ts    ← Historial de pagos
│   └── admin-payment-detail.component.ts ← Detalle de pago
├── notifications/
│   └── admin-notifications.component.ts ← Cola de notificaciones
├── audit/
│   └── admin-audit.component.ts       ← Visor de logs de auditoría
├── exchange-rates/
│   └── admin-exchange-rates.component.ts ← Gestión de tasas de cambio
└── settings/
    └── admin-settings.component.ts    ← Configuración del sistema
```

### Rutas

```typescript
// app.routes.ts — agregar una sola línea:
{
  path: 'admin',
  loadChildren: () =>
    import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
}

// features/admin/admin.routes.ts
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminComponent,
    canActivate: [adminGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: AdminDashboardComponent },
      { path: 'products', component: AdminProductsComponent },
      { path: 'products/new', component: AdminProductFormComponent },
      { path: 'products/:id/edit', component: AdminProductFormComponent },
      { path: 'inventory', component: AdminInventoryComponent },
      { path: 'orders', component: AdminOrdersComponent },
      { path: 'orders/:id', component: AdminOrderDetailComponent },
      { path: 'users', component: AdminUsersComponent },
      { path: 'users/:id', component: AdminUserDetailComponent },
      { path: 'payments', component: AdminPaymentsComponent },
      { path: 'payments/:id', component: AdminPaymentDetailComponent },
      { path: 'notifications', component: AdminNotificationsComponent },
      { path: 'audit', component: AdminAuditComponent },
      { path: 'exchange-rates', component: AdminExchangeRatesComponent },
      { path: 'settings', component: AdminSettingsComponent },
    ],
  },
];
```

### Guard

```typescript
// core/guards/admin.guard.ts
export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const usuario = auth.usuario();
  if (usuario?.rol === 'admin') return true;
  return router.parseUrl('/catalog');
};
```

---

## 2. Layout del Panel Admin

### AdminComponent — Estructura visual

```
┌─────────────────────────────────────────────────────────┐
│  🔧 Panel Admin                    [Usuario] [Cerrar]  │
├──────────┬──────────────────────────────────────────────┤
│          │                                              │
│ Dashboard│   ← Contenido de cada sub-ruta              │
│ Productos│                                              │
│ Inventario│                                             │
│ Órdenes  │                                              │
│ Usuarios │                                              │
│ Pagos    │                                              │
│ Notific. │                                              │
│ Auditoría│                                              │
│ Tasas    │                                              │
│ Config   │                                              │
│          │                                              │
├──────────┴──────────────────────────────────────────────┤
│  E-Commerce Enterprise © 2026                          │
└─────────────────────────────────────────────────────────┘
```

- Sidebar fija a la izquierda, colapsable en móvil
- Navbar diferente al de la tienda (sin carrito, sin catálogo)
- Footer mínimo
- Tema oscuro por defecto (diferencia visual con la tienda)

---

## 3. Detalle por Funcionalidad

### 3.1 Dashboard (`/admin/dashboard`)

**Propósito:** Vista general del estado del negocio.

| Métrica | Fuente | Endpoint necesario |
|---------|--------|--------------------|
| Órdenes hoy / semana / mes | `GET /admin/metrics/orders` | 🔴 Nuevo |
| Ingresos del período | `GET /admin/metrics/revenue` | 🔴 Nuevo |
| Productos activos | `GET /products` (conteo) | ✅ Existe |
| Productos sin stock | `GET /inventory` (filtro) | 🟡 Falta proxy |
| Órdenes pendientes | `GET /orders?status=draft,confirmed` | 🟡 Falta filtro |
| Pagos fallidos hoy | `GET /admin/metrics/payments` | 🔴 Nuevo |
| Usuarios registrados hoy | `GET /admin/metrics/users` | 🔴 Nuevo |
| Tasa de conversión | Calculada en frontend | N/A |

**UI:**
- 4 tarjetas de KPI arriba (órdenes, ingresos, usuarios, stock bajo)
- Gráfico de líneas: ingresos últimos 30 días
- Gráfico de barras: órdenes por estado
- Tabla: últimas 5 órdenes
- Tabla: productos con stock bajo (< 5 unidades)
- Enlace rápido a cada sección

---

### 3.2 Gestión de Productos (`/admin/products`)

**Endpoints existentes:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/products` | JwtAuthGuard | ✅ |
| GET | `/products/:id` | JwtAuthGuard | ✅ |
| POST | `/products` | `@Roles('admin')` | ✅ |
| PATCH | `/products/:id` | `@Roles('admin')` | ✅ |
| DELETE | `/products/:id` | `@Roles('admin')` | ✅ |
| GET | `/products/categories` | JwtAuthGuard | ✅ |

**UI — Lista (`admin-products`):**
- Tabla con columnas: Imagen, Nombre, Categoría, Precio, Stock, Activo, Acciones
- Filtros: categoría, activo/inactivo, búsqueda por nombre
- Ordenar por: nombre, precio, stock
- Acciones: Editar, Desactivar/Activar, Eliminar
- Botón "Nuevo Producto" → `/admin/products/new`
- Botón "Sincronizar con Odoo" → `POST /products/sync` (🔴 nuevo endpoint)

**UI — Formulario (`admin-product-form`):**
- Campos: nombre, descripción, categoría, precio, imagen (URL), activo
- Modo crear vs editar (reutiliza mismo componente)
- Validaciones: nombre requerido, precio > 0, categoría requerida
- Botón "Guardar" y "Cancelar"

---

### 3.3 Gestión de Inventario (`/admin/inventory`)

**Endpoints necesarios:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/inventory` | `@Roles('admin')` | 🟡 Falta proxy en gateway |
| GET | `/inventory/:productId` | `@Roles('admin')` | 🟡 Falta proxy en gateway |
| POST | `/inventory/:productId/adjust` | `@Roles('admin')` | 🔴 Nuevo |
| POST | `/inventory/sync` | `@Roles('admin')` | 🔴 Nuevo |

**UI — Lista (`admin-inventory`):**
- Tabla: Producto, Stock Actual, Stock Reservado, Stock Disponible, Última Sincronización, Acciones
- Filtros: stock bajo (< 5), agotado (0), todos
- Indicador visual: 🟢 stock OK, 🟡 bajo, 🔴 agotado
- Botón "Sincronizar con Odoo" → `POST /inventory/sync`
- Acción "Ajustar" → abre modal `admin-inventory-adjust`

**UI — Ajuste (`admin-inventory-adjust`):**
- Producto (solo lectura)
- Stock actual (solo lectura)
- Tipo de ajuste: Entrada (+) / Salida (-) / Corrección (=)
- Cantidad
- Motivo del ajuste (requerido)
- Botón "Confirmar Ajuste"

---

### 3.4 Gestión de Órdenes (`/admin/orders`)

**Endpoints existentes:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/orders` | JwtAuthGuard | ✅ (ver nota) |
| GET | `/orders/:id` | JwtAuthGuard | ✅ |
| PATCH | `/orders/:id/status` | `@Roles('admin')` | ✅ |

**⚠️ Fix necesario:** `GET /orders` debe aceptar query params de filtrado:
- `?status=draft` — filtrar por estado
- `?userId=123` — filtrar por usuario
- `?from=2026-01-01&to=2026-06-30` — rango de fechas
- `?page=1&limit=20` — paginación

**UI — Lista (`admin-orders`):**
- Tabla: ID, Fecha, Cliente, Items, Total, Estado, Acciones
- Filtros: estado (tabs), rango de fechas, búsqueda por ID o cliente
- Badges de estado con colores (igual que la tienda pero para todos los estados)
- Acción "Ver Detalle" → `/admin/orders/:id`
- Acción rápida: cambiar estado (dropdown inline)

**UI — Detalle (`admin-order-detail`):**
- Info completa de la orden (igual que la tienda)
- Sección adicional: datos del cliente (nombre, email, teléfono)
- Timeline de estados con fechas
- Botón "Cambiar Estado" → dropdown con transiciones válidas según FSM:
  - `draft` → `confirmed` / `cancelled`
  - `confirmed` → `paid` / `cancelled`
  - `paid` → `shipped`
  - `shipped` → `delivered`
- Historial de pagos asociados
- Botón "Reenviar Notificación"

---

### 3.5 Gestión de Usuarios (`/admin/users`)

**Endpoints necesarios:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/users` | `@Roles('admin')` | 🔴 Nuevo |
| GET | `/users/:id` | admin or self | ✅ |
| PATCH | `/users/:id/role` | `@Roles('admin')` | 🔴 Nuevo |
| PATCH | `/users/:id/status` | `@Roles('admin')` | 🔴 Nuevo (activar/desactivar) |
| DELETE | `/users/:id` | admin or self | ✅ |

**UI — Lista (`admin-users`):**
- Tabla: Avatar, Nombre, Email, Rol, Estado (activo/inactivo), Fecha registro, Órdenes, Acciones
- Filtros: rol (admin/customer), estado, búsqueda por nombre/email
- Acción "Ver Detalle" → `/admin/users/:id`
- Acción rápida: cambiar rol (dropdown)

**UI — Detalle (`admin-user-detail`):**
- Info del usuario (nombre, email, teléfono, rol, fecha registro)
- Direcciones guardadas
- Últimas 10 órdenes
- Cambiar rol (admin ↔ customer)
- Activar/Desactivar cuenta
- Botón "Ver todas las órdenes de este usuario" → `/admin/orders?userId=X`

---

### 3.6 Gestión de Pagos (`/admin/payments`)

**Endpoints necesarios:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/payments` | `@Roles('admin')` | 🔴 Nuevo |
| GET | `/payments/:id` | `@Roles('admin')` | 🔴 Nuevo |
| POST | `/payments/:id/refund` | `@Roles('admin')` | 🔴 Nuevo (futuro) |

**UI — Lista (`admin-payments`):**
- Tabla: ID, Orden, Monto, Método, Estado, Fecha, Acciones
- Filtros: estado (pendiente/completado/fallido), método, rango de fechas
- Badges de estado con colores
- Acción "Ver Detalle"

**UI — Detalle (`admin-payment-detail`):**
- Info del pago (monto, método, estado, referencia EnZona)
- Link a la orden asociada
- Timeline: creación → procesamiento → completado/fallido
- Si falló: botón "Reintentar"
- Si completado: información de conciliación con Odoo

---

### 3.7 Notificaciones (`/admin/notifications`)

**Endpoints necesarios:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/notifications` | `@Roles('admin')` | 🟡 Falta proxy |
| GET | `/notifications/:id` | `@Roles('admin')` | 🟡 Falta proxy |
| POST | `/notifications/process` | `@Roles('admin')` | 🟡 Falta proxy |
| POST | `/notifications/:id/retry` | `@Roles('admin')` | 🔴 Nuevo |

**UI (`admin-notifications`):**
- Tabla: Destinatario, Tipo, Estado, Fecha creación, Fecha envío, Acciones
- Filtros: estado (pendiente/enviada/fallida), tipo
- Acción "Reintentar" (para fallidas)
- Botón "Procesar pendientes" → `POST /notifications/process`
- Contador de pendientes en el sidebar

---

### 3.8 Auditoría (`/admin/audit`)

**Endpoints necesarios:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/audit` | `@Roles('admin')` | 🔴 Nuevo controller |
| GET | `/audit/stats` | `@Roles('admin')` | 🔴 Nuevo |

**El `AuditService.buscar()` ya existe**, solo falta exponerlo.

**UI (`admin-audit`):**
- Tabla: Fecha, Usuario, Acción, IP, Detalle
- Filtros: acción (login, registro, crear_orden, crear_pago, webhook_pago, cambio_estado, etc.), usuario, rango de fechas
- Paginación (los logs pueden ser muchos)
- Exportar a CSV
- Estadísticas rápidas: logins hoy, órdenes creadas hoy, errores

---

### 3.9 Tasas de Cambio (`/admin/exchange-rates`)

**Endpoints existentes:**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/exchange-rates` | `@Public()` | ✅ |
| GET | `/exchange-rates/convert` | `@Public()` | ✅ |
| POST | `/exchange-rates` | `@Roles('admin')` | ✅ |

**UI (`admin-exchange-rates`):**
- Tabla: Moneda origen, Moneda destino, Tasa, Última actualización
- Formulario para agregar/editar tasa
- Conversor rápido (para verificar que la tasa funciona)
- Historial de cambios (🔴 nuevo endpoint)

---

### 3.10 Configuración (`/admin/settings`)

**Endpoints necesarios (todos nuevos):**
| Método | Ruta | Guard | Estado |
|--------|------|-------|--------|
| GET | `/admin/settings` | `@Roles('admin')` | 🔴 Nuevo |
| PATCH | `/admin/settings` | `@Roles('admin')` | 🔴 Nuevo |

**UI (`admin-settings`):**
- Modo EnZona: Mock / Producción (toggle)
- Sincronización Odoo: intervalo del cron, botón sincronizar ahora
- Umbral de stock bajo (número)
- Circuit Breaker: timeout, umbral de error, tiempo de reset
- Feature flags: registro abierto, catálogo público, checkout habilitado
- Información del sistema: versión, uptime, conexiones Redis/PostgreSQL

---

## 4. Cambios en el Backend (Gateway)

### 4.1 Nuevos proxies en el gateway

```typescript
// proxy/inventory-proxy.controller.ts — NUEVO
@Controller('inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class InventoryProxyController {
  @Get()           findAll()    // → inventory-service GET /inventory
  @Get(':id')      findOne()    // → inventory-service GET /inventory/:productId
  @Post('sync')    syncFromOdoo() // → inventory-service POST /inventory/sync
  @Post(':id/adjust') adjust()  // → inventory-service POST /inventory/:productId/adjust
}

// proxy/notification-proxy.controller.ts — NUEVO
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class NotificationProxyController {
  @Get()           findAll()     // → notification-service GET /notifications
  @Get(':id')      findOne()     // → notification-service GET /notifications/:id
  @Post('process') processAll()  // → notification-service POST /notifications/process
  @Post(':id/retry') retry()    // → notification-service POST /notifications/:id/retry
}

// proxy/payment-proxy.controller.ts — AGREGAR
@Get()           @Roles('admin')  // Listar todos los pagos
@Get(':id')      @Roles('admin')  // Detalle de pago
```

### 4.2 Nuevo controller de auditoría

```typescript
// audit/audit.controller.ts — NUEVO
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AuditController {
  @Get()           buscar(@Query() filtros) // Usa AuditService.buscar() existente
  @Get('stats')   estadisticas()            // NUEVO: conteos por acción/fecha
}
```

### 4.3 Nuevos endpoints en UsersController

```typescript
// users/users.controller.ts — AGREGAR
@Get()             @Roles('admin')  // Listar todos los usuarios (con paginación/búsqueda)
@Patch(':id/role') @Roles('admin')  // Cambiar rol de usuario
@Patch(':id/status') @Roles('admin') // Activar/desactivar usuario
```

### 4.4 Fix de seguridad en órdenes

```typescript
// proxy/order-proxy.controller.ts — MODIFICAR
@Get()  // Si el usuario es customer: agregar ?userId=X del JWT
        // Si el usuario es admin: permitir ver todas con filtros opcionales
```

### 4.5 Nuevo controller de métricas

```typescript
// admin/metrics.controller.ts — NUEVO
@Controller('admin/metrics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminMetricsController {
  @Get('orders')    // Órdenes por período
  @Get('revenue')   // Ingresos por período
  @Get('payments')  // Pagos exitosos/fallidos
  @Get('users')     // Registros por período
}
```

### 4.6 Nuevo controller de configuración

```typescript
// admin/settings.controller.ts — NUEVO
@Controller('admin/settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminSettingsController {
  @Get()            // Leer configuración actual
  @Patch()          // Actualizar configuración
}
```

### 4.7 Hacer público el catálogo (opcional)

```typescript
// proxy/product-proxy.controller.ts — MODIFICAR
@Public()  // Agregar a: GET /products, GET /products/:id, GET /products/categories,
           // GET /products/with-stock, GET /products/catalogo-completo
```

---

## 5. Servicio Frontend Admin

```typescript
// services/admin.service.ts — NUEVO
@Injectable({ providedIn: 'root' })
export class AdminService {
  constructor(private http: OdooHttpService) {}

  // Dashboard
  obtenerMetricas(periodo: string): Observable<AdminMetrics> {
    return this.http.get(`/admin/metrics/${periodo}`);
  }

  // Inventario
  obtenerInventario(filtros?): Observable<InventarioPaginado> {
    return this.http.get('/inventory', { params: filtros });
  }
  ajustarStock(productId: string, ajuste: AjusteStock): Observable<any> {
    return this.http.post(`/inventory/${productId}/adjust`, ajuste);
  }
  sincronizarInventario(): Observable<any> {
    return this.http.post('/inventory/sync', {});
  }

  // Auditoría
  obtenerLogs(filtros?): Observable<LogsPaginado> {
    return this.http.get('/audit', { params: filtros });
  }

  // Notificaciones
  obtenerNotificaciones(filtros?): Observable<NotificacionesPaginado> {
    return this.http.get('/notifications', { params: filtros });
  }
  procesarPendientes(): Observable<any> {
    return this.http.post('/notifications/process', {});
  }

  // Configuración
  obtenerConfig(): Observable<ConfigSistema> {
    return this.http.get('/admin/settings');
  }
  actualizarConfig(config: Partial<ConfigSistema>): Observable<any> {
    return this.http.patch('/admin/settings', config);
  }
}
```

---

## 6. Navbar Diferenciado

El navbar dentro del panel admin es **diferente** al de la tienda:

| Elemento | Tienda | Admin |
|----------|--------|-------|
| Logo | Tienda nombre | "🔧 Panel Admin" |
| Links | Catálogo, Carrito, Cuenta | Dashboard, Productos, Inventario, etc. |
| Carrito | Sí (con badge) | No |
| Usuario | Mi Cuenta | Volver a Tienda |
| Breadcrumb | Catálogo > Producto | Admin > Órdenes > #123 |

**Implementación:** `AdminComponent` tiene su propio navbar y sidebar. No usa el `NavbarComponent` de la tienda.

---

## 7. Resumen de Endpoints — Estado Actual vs Necesario

| Endpoint | Método | Guard | Estado |
|----------|--------|-------|--------|
| `/products` (CRUD) | GET/POST/PATCH/DELETE | mixto | ✅ Existente |
| `/products/sync` | POST | admin | 🔴 Nuevo |
| `/inventory` | GET | admin | 🟡 Falta proxy |
| `/inventory/:id` | GET | admin | 🟡 Falta proxy |
| `/inventory/:id/adjust` | POST | admin | 🔴 Nuevo |
| `/inventory/sync` | POST | admin | 🔴 Nuevo |
| `/orders` (con filtros) | GET | mixto | 🟡 Falta filtros |
| `/orders/:id` | GET | mixto | ✅ Existente |
| `/orders/:id/status` | PATCH | admin | ✅ Existente |
| `/users` | GET | admin | 🔴 Nuevo |
| `/users/:id` | GET | admin/self | ✅ Existente |
| `/users/:id/role` | PATCH | admin | 🔴 Nuevo |
| `/users/:id/status` | PATCH | admin | 🔴 Nuevo |
| `/payments` | GET | admin | 🔴 Nuevo |
| `/payments/:id` | GET | admin | 🔴 Nuevo |
| `/notifications` | GET | admin | 🟡 Falta proxy |
| `/notifications/:id` | GET | admin | 🟡 Falta proxy |
| `/notifications/process` | POST | admin | 🟡 Falta proxy |
| `/audit` | GET | admin | 🔴 Nuevo controller |
| `/audit/stats` | GET | admin | 🔴 Nuevo |
| `/exchange-rates` | GET/POST | mixto | ✅ Existente |
| `/admin/metrics/*` | GET | admin | 🔴 Nuevo |
| `/admin/settings` | GET/PATCH | admin | 🔴 Nuevo |

**Leyenda:** ✅ Existe | 🟡 Falta proxy/filtros | 🔴 Nuevo

---

## 8. Orden de Implementación Sugerido

| Fase | Funcionalidad | Prioridad | Esfuerzo |
|------|---------------|-----------|----------|
| **1** | Admin layout + guard + sidebar | Alta | Bajo |
| **2** | Gestión de Productos (CRUD) | Alta | Medio |
| **3** | Gestión de Órdenes (admin) | Alta | Medio |
| **4** | Fix seguridad órdenes (filtrar por userId) | Alta | Bajo |
| **5** | Gestión de Usuarios | Alta | Medio |
| **6** | Inventario (proxy + ajuste) | Media | Medio |
| **7** | Auditoría (controller + UI) | Media | Medio |
| **8** | Dashboard con métricas | Media | Alto |
| **9** | Pagos (lista + detalle) | Media | Medio |
| **10** | Notificaciones (proxy + UI) | Baja | Bajo |
| **11** | Tasas de cambio | Baja | Bajo |
| **12** | Configuración del sistema | Baja | Alto |
| **13** | Hacer público el catálogo | Baja | Bajo |
