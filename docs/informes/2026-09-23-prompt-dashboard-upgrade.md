# Prompt: Upgrade Profesional del Dashboard Admin — Ecommerce Enterprise

---

## 🎯 Objetivo

Transformar el dashboard admin actual (3 tarjetas estáticas con contadores) en un panel profesional con KPIs en tiempo real, gráficos interactivos, actividad reciente y alertas de inventario, siguiendo las mejores prácticas de Angular 18 y diseño de dashboards enterprise.

---

## 📐 Contexto del Proyecto

### Stack Técnico
| Capa | Tecnología |
|------|-----------|
| Frontend | Angular 20 (standalone components, signals, `OnPush`) |
| Estilos | Tailwind CSS 4 (utility-first, sin archivos SCSS) |
| i18n | `TransPipe` + `TranslationService` (es-CU) |
| Estado | Angular signals (`signal()`, `computed()`) — NO NgRx |
| HTTP | `HttpClient` + `firstValueFrom()` de RxJS |
| Backend | NestJS gateway en `localhost:3000/api/v1` |
| Auth | JWT + AdminGuard (`admin.guard.ts`) |

### Estructura de Archivos Relevante

```
frontend/src/app/features/admin/
├── admin-dashboard.component.ts    ← Shell con sidebar/nav
├── admin-overview.component.ts     ← ⚡ ESTE es el dashboard a transformar
├── admin.service.ts                ← Servicio HTTP con todas las APIs
├── admin.routes.ts                 ← Rutas lazy-load
├── admin-orders.component.ts       ← Tabla de órdenes (referencia de patrones)
├── admin-products.component.ts
├── admin-users.component.ts
├── admin-inventory.component.ts
├── admin-coupons.component.ts
├── admin-audit.component.ts
├── admin-exchange-rates.component.ts
├── admin-reviews.component.ts
└── admin-pickup-locations.component.ts
```

### APIs Backend Disponibles (ya implementadas)

| Endpoint | Retorna | Uso en Dashboard |
|----------|---------|------------------|
| `GET /products/count` | `number` | Contador de productos |
| `GET /orders/count` | `number` | Contador de órdenes |
| `GET /admin/users/count` | `number` | Contador de usuarios |
| `GET /orders` | `AdminOrder[]` | Últimas órdenes, agrupación por estado |
| `GET /products` | `AdminProduct[]` | Top productos por calificación/stock |
| `GET /admin/users` | `AdminUser[]` | Últimos registros |
| `GET /inventory` | `AdminInventoryItem[]` | Alertas stock bajo |
| `GET /admin/audit` | `AdminAuditEntry[]` | Feed de actividad |
| `GET /payments/order/:orderId` | Payment | Estado de pago |

### APIs Backend que NO existen (necesarias para KPIs avanzados)

| Endpoint Propuesto | Descripción |
|-------------------|-------------|
| `GET /orders/stats/revenue` | Ingresos totales y por período |
| `GET /orders/stats/by-status` | Conteo de órdenes agrupadas por estado |
| `GET /products/stats/top-selling` | Top N productos más vendidos |
| `GET /inventory/low-stock` | Productos con stock bajo (`stockDisponible < stockMinimo`) |

---

## 🔴 Estado Actual (Lo que hay ahora)

El componente `admin-overview.component.ts` muestra únicamente:

```html
<div class="grid grid-cols-1 md:grid-cols-3 gap-6">
  <!-- 3 tarjetas planas: Productos, Órdenes, Usuarios -->
  <div class="bg-white rounded-lg shadow p-6">
    <p class="text-sm text-gray-500">Productos</p>
    <p class="text-3xl font-bold text-blue-600">{{ estadisticas().productos ?? '—' }}</p>
  </div>
  <!-- ... lo mismo para Órdenes y Usuarios -->
</div>
```

**Problemas:**
- ❌ Sin indicadores de tendencia (¿subió o bajó vs ayer/semana pasada?)
- ❌ Sin gráficos de ningún tipo
- ❌ Sin actividad reciente (últimas órdenes, pagos, registros)
- ❌ Sin alertas de inventario bajo
- ❌ Sin desglose de órdenes por estado
- ❌ No usa `AdminService` (duplica la lógica HTTP directamente en el componente)
- ❌ No hay manejo de errores visible al usuario
- ❌ No hay auto-refresh ni indicador de "datos en vivo"

---

## 🟢 Estado Deseado (Lo que se quiere lograr)

### Layout del Dashboard (4 filas)

```
┌──────────────────────────────────────────────────────────────────┐
│  Fila 1: KPI Cards (4 tarjetas con tendencia)                    │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │ Ingresos  │ │ Órdenes  │ │ Usuarios │ │ Productos│           │
│  │ $12,450   │ │ 87       │ │ 234      │ │ 42       │           │
│  │ ↗ +12.3%  │ │ ↘ -3.1%  │ │ ↗ +5.7%  │ │ ↔ 0%     │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
├──────────────────────────────────────────────────────────────────┤
│  Fila 2: Gráficos (2 columnas)                                   │
│  ┌────────────────────┐ ┌───────────────────┐                   │
│  │ 📊 Ingresos/Órdenes │ │ 🍩 Órdenes por    │                   │
│  │    por día          │ │    Estado (donut) │                   │
│  │    (últimos 7 días)  │ │                   │                   │
│  └────────────────────┘ └───────────────────┘                   │
├──────────────────────────────────────────────────────────────────┤
│  Fila 3: 2 columnas                                              │
│  ┌────────────────────┐ ┌───────────────────┐                   │
│  │ 🕐 Actividad Reciente│ │ ⚠️ Alertas Stock  │                   │
│  │ (últimas 10 acciones│ │ (stock < mínimo)  │                   │
│  │  de audit)          │ │                   │                   │
│  └────────────────────┘ └───────────────────┘                   │
├──────────────────────────────────────────────────────────────────┤
│  Fila 4: Top 5 Productos Más Vendidos (tabla compacta)           │
│  ┌──────────────────────────────────────────┐                   │
│  │ # │ Producto     │ Vendidos │ Ingresos   │                   │
│  │ 1 │ Laptop HP    │ 23       │ $15,400    │                   │
│  │ 2 │ Mouse Logitech│ 45      │ $1,350     │                   │
│  └──────────────────────────────────────────┘                   │
└──────────────────────────────────────────────────────────────────┘
```

### Detalle por Sección

#### 1. KPI Cards con Tendencia
- 4 tarjetas: **Ingresos**, **Órdenes**, **Usuarios**, **Productos**
- Cada tarjeta muestra:
  - Valor actual (número grande)
  - Tendencia porcentual vs período anterior (↗ verde / ↘ rojo / ↔ gris)
  - Ícono contextual (usar emojis o SVG inline, sin librería de íconos nueva)
  - Mini sparkline opcional (3-5 puntos)
- **Fuente de datos**: APIs existentes + nuevos endpoints de stats

#### 2. Gráfico de Ingresos/Órdenes por Día
- Gráfico de barras o área (últimos 7 días)
- Eje X: fechas, Eje Y: ingresos (MLC) o cantidad de órdenes
- Toggle para cambiar entre vista de ingresos y vista de órdenes
- **Librería**: `chart.js` + `ng2-charts` (ligero, Angular-native) o `ngx-charts`
- **Fuente de datos**: `GET /orders` filtrado por fecha, o nuevo endpoint `GET /orders/stats/revenue`

#### 3. Donut de Órdenes por Estado
- Gráfico donut con los estados: `draft`, `confirmed`, `paid`, `shipped`, `delivered`, `cancelled`
- Colores consistentes con los que ya usa `admin-orders.component.ts`
- Click en segmento filtra la tabla de órdenes (navega a `/admin/orders?status=paid`)
- **Fuente de datos**: `GET /orders` agrupado en frontend, o `GET /orders/stats/by-status`

#### 4. Actividad Reciente (Activity Feed)
- Lista scrollable de las últimas 10-15 acciones del sistema
- Cada item muestra: ícono de tipo, descripción, timestamp relativo ("hace 5 min")
- Tipos: nueva orden, pago completado, usuario registrado, stock sync, etc.
- **Fuente de datos**: `GET /admin/audit` con límite + mapeo de `accion` a ícono/texto

#### 5. Alertas de Inventario Bajo
- Lista de productos donde `stockDisponible < stockMinimo`
- Cada item muestra: nombre del producto, stock actual vs mínimo, badge de severidad (crítico <50%, bajo <100%)
- Botón "Ver Inventario" que navega a `/admin/inventory`
- **Fuente de datos**: `GET /inventory` filtrado en frontend, o `GET /inventory/low-stock`

#### 6. Top 5 Productos Más Vendidos
- Tabla compacta con: posición, nombre, unidades vendidas, ingresos generados
- **Fuente de datos**: `GET /orders` → agrupar `items` por `productId` en frontend, o nuevo endpoint `GET /products/stats/top-selling`

---

## 🛠️ Instrucciones de Implementación

### Fase 1: Backend — Nuevos Endpoints de Stats

Crear un `StatsController` en el **order-service** y exponerlo vía el **API Gateway**:

**Archivo: `backend/services/order-service/src/app/stats/stats.controller.ts`**
```typescript
@Controller('stats')
export class StatsController {
  // GET /stats/revenue?days=7
  // Retorna: { data: [{ date: '2026-09-17', revenue: 12500, orderCount: 8 }] }

  // GET /stats/orders-by-status
  // Retorna: { draft: 5, confirmed: 12, paid: 34, shipped: 8, cancelled: 3 }

  // GET /stats/top-products?limit=5
  // Retorna: [{ productId, nombre, totalVendido, ingresos }]
}
```

**Archivo: `backend/services/inventory-service/src/app/inventory.controller.ts`** (agregar endpoint)
```typescript
// GET /inventory/low-stock
// Retorna: [{ productId, nombre, stockDisponible, stockMinimo }]
```

**Archivo: `backend/src/app/proxy/`** (agregar proxy controller para `/stats` y `/inventory/low-stock`)

### Fase 2: Frontend — Extender AdminService

**Archivo: `admin.service.ts`** (agregar métodos)
```typescript
// Nuevas interfaces
export interface RevenueDataPoint { date: string; revenue: number; orderCount: number; }
export interface OrdersByStatus { [status: string]: number; }
export interface TopProduct { productId: number; nombre: string; totalVendido: number; ingresos: number; }
export interface LowStockAlert { productId: number; nombre: string; stockDisponible: number; stockMinimo: number; }

// Nuevos métodos
async obtenerIngresos(dias: number = 7): Promise<RevenueDataPoint[]>
async obtenerOrdenesPorEstado(): Promise<OrdersByStatus>
async obtenerTopProductos(limite: number = 5): Promise<TopProduct[]>
async obtenerAlertasStockBajo(): Promise<LowStockAlert[]>
```

### Fase 3: Frontend — Dashboard Component

**Opción A (recomendada): Un solo componente ampliado**
- Modificar `admin-overview.component.ts` directamente
- Usar `computed()` signals para datos derivados
- Cargar datos en paralelo con `Promise.allSettled()`

**Opción B: Componentes hijos**
- Crear sub-componentes para cada sección:
  - `dashboard-kpi-cards.component.ts`
  - `dashboard-revenue-chart.component.ts`
  - `dashboard-orders-donut.component.ts`
  - `dashboard-activity-feed.component.ts`
  - `dashboard-low-stock-alerts.component.ts`
  - `dashboard-top-products.component.ts`

> **Recomendación**: Usar Opción A si el template < 300 líneas. Si supera eso, Opción B.

### Fase 4: Instalar dependencia de gráficos

```bash
yarn add chart.js ng2-charts --cwd apps/ecommerce-enterprise/frontend
```

O alternativamente:
```bash
yarn add @swimlane/ngx-charts --cwd apps/ecommerce-enterprise/frontend
```

> **Nota**: `ng2-charts` es más ligero y directo. `ngx-charts` tiene más tipos de gráficos pero es más pesado.

### Fase 5: Actualizar rutas (si se crean sub-componentes)

```typescript
// admin.routes.ts — No requiere cambios si se usa Opción A
// Si se usa Opción B, los sub-componentes se importan dentro del overview
```

---

## 📏 Restricciones y Convenciones (OBLIGATORIO)

1. **Standalone components** — Todos los componentes nuevos deben ser `standalone: true`
2. **Signals** — Usar `signal()` y `computed()` para estado reactivo, NO `BehaviorSubject`
3. **OnPush** — Todos los componentes deben tener `changeDetection: ChangeDetectionStrategy.OnPush`
4. **Tailwind CSS** — Todo el styling con clases Tailwind, ZERO SCSS/CSS files nuevos
5. **TransPipe** — Textos visibles al usuario deben usar `{{ 'key' | trans }}`, agregar keys a `es-cu.ts`
6. **firstValueFrom** — Usar `firstValueFrom()` para conversiones Observable→Promise, NO `.toPromise()`
7. **AdminService** — Centralizar todas las llamadas HTTP en `AdminService`, NO inyectar `HttpClient` directamente en componentes
8. **Error handling** — Mostrar errores al usuario con un estado `error = signal<string | null>(null)` y un bloque `@if (error())`
9. **Loading states** — Usar `cargando = signal(true)` con indicador visual
10. **No nuevas librerías de UI** — No instalar Angular Material, PrimeNG, etc. Solo Tailwind + librería de gráficos
11. **Responsive** — El dashboard debe funcionar en mobile (1 col), tablet (2 cols), desktop (4 cols) con `grid-cols-1 md:grid-cols-2 lg:grid-cols-4`
12. **Lazy loading** — Las rutas ya usan `loadComponent`, mantener ese patrón
13. **withCredentials** — Todas las llamadas admin deben pasar `{ withCredentials: true }` (ya lo hace AdminService)
14. **Yarn** — Usar `yarn` para instalar dependencias, NO `npm`

---

## 🔑 Interfaces TypeScript de Referencia

```typescript
// ── KPI Card ──
interface KpiCard {
  label: string;           // 'Ingresos', 'Órdenes', etc.
  value: number | null;
  previousValue: number | null;
  trend: 'up' | 'down' | 'neutral';
  trendPercent: number;    // ej: +12.3
  icon: string;            // emoji o SVG key
  color: 'blue' | 'green' | 'purple' | 'orange';
}

// ── Revenue Chart ──
interface RevenueDataPoint {
  date: string;            // '2026-09-17'
  revenue: number;
  orderCount: number;
}

// ── Orders by Status (donut) ──
interface OrdersByStatus {
  draft: number;
  confirmed: number;
  paid: number;
  shipped: number;
  delivered: number;
  cancelled: number;
}

// ── Activity Feed Item ──
interface ActivityItem {
  id: number;
  type: 'order' | 'payment' | 'user' | 'inventory' | 'coupon';
  description: string;
  timestamp: Date;
  userId?: number;
}

// ── Low Stock Alert ──
interface LowStockAlert {
  productId: number;
  nombre: string;
  stockDisponible: number;
  stockMinimo: number;
  severity: 'critical' | 'warning';  // critical < 50% of minimo, warning < 100%
}

// ── Top Product ──
interface TopProduct {
  productId: number;
  nombre: string;
  totalVendido: number;
  ingresos: number;
}
```

---

## 🎨 Diseño Visual (Tailwind Reference)

### KPI Card
```html
<div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow">
  <div class="flex items-center justify-between mb-3">
    <span class="text-sm font-medium text-gray-500">{{ label }}</span>
    <span class="text-2xl">{{ icon }}</span>
  </div>
  <p class="text-3xl font-bold" [class]="valueColor">{{ value }}</p>
  <div class="flex items-center gap-1 mt-2">
    <span [class]="trendColor">{{ trendIcon }}</span>
    <span class="text-xs font-medium" [class]="trendColor">{{ trendPercent }}%</span>
    <span class="text-xs text-gray-400">vs semana anterior</span>
  </div>
</div>
```

### Color Palette por KPI
| KPI | bg-light | text-bold | Icon |
|-----|----------|-----------|------|
| Ingresos | `bg-emerald-50` | `text-emerald-600` | 💰 |
| Órdenes | `bg-blue-50` | `text-blue-600` | 📦 |
| Usuarios | `bg-violet-50` | `text-violet-600` | 👥 |
| Productos | `bg-amber-50` | `text-amber-600` | 🏷️ |

### Alertas de Stock
```html
<div class="flex items-center gap-3 p-3 rounded-lg" [class]="alertBg">
  <span class="text-lg">{{ severityIcon }}</span>
  <div class="flex-1 min-w-0">
    <p class="text-sm font-medium text-gray-800 truncate">{{ nombre }}</p>
    <p class="text-xs text-gray-500">{{ stockDisponible }} / {{ stockMinimo }} mínimo</p>
  </div>
  <span class="text-xs font-semibold px-2 py-0.5 rounded-full" [class]="badgeClass">
    {{ severityLabel }}
  </span>
</div>
```

### Activity Feed Item
```html
<div class="flex items-start gap-3 py-2 border-b border-gray-50 last:border-0">
  <span class="text-lg mt-0.5">{{ typeIcon }}</span>
  <div class="flex-1 min-w-0">
    <p class="text-sm text-gray-700 truncate">{{ description }}</p>
    <p class="text-xs text-gray-400">{{ relativeTime }}</p>
  </div>
</div>
```

---

## ✅ Criterios de Verificación

### Funcional
- [ ] Las 4 KPI cards muestran valores correctos desde las APIs
- [ ] Las tendencias se calculan correctamente (comparación vs período anterior)
- [ ] El gráfico de ingresos se renderiza con datos de los últimos 7 días
- [ ] El donut de órdenes por estado muestra los 6 estados con colores correctos
- [ ] El activity feed muestra las últimas 10 entradas de auditoría
- [ ] Las alertas de stock bajo solo aparecen cuando `stockDisponible < stockMinimo`
- [ ] La tabla de top productos muestra 5 filas con datos reales
- [ ] Click en "Ver Órdenes" navega a `/admin/orders`
- [ ] Click en segmento del donut navega a `/admin/orders?status=paid`
- [ ] El dashboard es responsive (mobile/tablet/desktop)

### Técnico
- [ ] `yarn build` compila sin errores
- [ ] Todos los componentes son `standalone: true` + `OnPush`
- [ ] No se inyecta `HttpClient` directamente en el overview (solo `AdminService`)
- [ ] Los textos visibles usan `TransPipe`
- [ ] No hay archivos `.scss` o `.css` nuevos
- [ ] Los errores de API se muestran al usuario (no solo en console)
- [ ] Los estados de carga muestran skeleton/spinner
- [ ] Los endpoints backend nuevos tienen DTOs con `class-validator`

### Performance
- [ ] Las llamadas HTTP se ejecutan en paralelo (`Promise.allSettled`)
- [ ] Los gráficos usan `OnPush` y no re-renderizan innecesariamente
- [ ] El dashboard carga en < 2 segundos con datos reales

---

## 📁 Resumen de Archivos a Crear/Modificar

### Backend (nuevos)
| Archivo | Propósito |
|---------|-----------|
| `order-service/src/app/stats/stats.controller.ts` | Endpoint de revenue, orders-by-status, top-products |
| `order-service/src/app/stats/stats.service.ts` | Lógica de agregación de stats |
| `order-service/src/app/stats/stats.module.ts` | Módulo de stats |
| `order-service/src/app/dto/stats.dto.ts` | DTOs de query params |
| `inventory-service/src/app/inventory.controller.ts` | Agregar `GET /low-stock` |
| `backend/src/app/proxy/stats-proxy.controller.ts` | Proxy de stats en gateway |

### Frontend (modificados)
| Archivo | Cambio |
|---------|--------|
| `admin-overview.component.ts` | Dashboard completo con KPIs, gráficos, feeds |
| `admin.service.ts` | Agregar interfaces y métodos de stats |
| `core/i18n/translations/es-cu.ts` | Agregar keys de traducción |

### Frontend (nuevos — solo si Opción B)
| Archivo | Propósito |
|---------|-----------|
| `admin/dashboard-kpi-cards.component.ts` | KPI cards con tendencia |
| `admin/dashboard-revenue-chart.component.ts` | Gráfico de ingresos |
| `admin/dashboard-orders-donut.component.ts` | Donut de estados |
| `admin/dashboard-activity-feed.component.ts` | Feed de actividad |
| `admin/dashboard-low-stock-alerts.component.ts` | Alertas de stock |
| `admin/dashboard-top-products.component.ts` | Top productos |

### Dependencias
```bash
yarn add chart.js ng2-charts --cwd apps/ecommerce-enterprise/frontend
```

---

## 🚀 Orden de Ejecución Recomendado

1. **Instalar dependencia de gráficos** (`chart.js` + `ng2-charts`)
2. **Backend**: Crear `StatsController` en order-service con `GET /stats/revenue`, `GET /stats/orders-by-status`, `GET /stats/top-products`
3. **Backend**: Agregar `GET /inventory/low-stock` en inventory-service
4. **Backend**: Crear proxy controllers en el API Gateway
5. **Frontend**: Agregar interfaces y métodos en `AdminService`
6. **Frontend**: Agregar keys de traducción en `es-cu.ts`
7. **Frontend**: Implementar KPI cards con tendencia en `admin-overview.component.ts`
8. **Frontend**: Implementar gráfico de ingresos con `ng2-charts`
9. **Frontend**: Implementar donut de órdenes por estado
10. **Frontend**: Implementar activity feed desde audit
11. **Frontend**: Implementar alertas de stock bajo
12. **Frontend**: Implementar top 5 productos
13. **Verificar**: `yarn build`, probar en navegador, verificar responsive

---

*Prompt generado para el proyecto ecommerce-enterprise — Angular 18 + NestJS + Tailwind*
