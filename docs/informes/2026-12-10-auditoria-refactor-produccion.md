# Auditoría de producción y plan de refactor — ecommerce-enterprise

**Fecha:** 10/12/2026
**Alcance:** `apps/ecommerce-enterprise/backend` (API Gateway + 5 microservicios), `apps/ecommerce-enterprise/frontend`, `libs/*` compartidas.
**Restricción acordada:** solo refactor interno — **no** se cambian endpoints, DTOs públicos ni contratos con el frontend.
**Método:** lectura de código, métricas estáticas y ejecución real de `lint` y `build` de producción.

> **Estado a 11/12/2026 — C1–C4 resueltos y verificados.** Detalle en la Round 27 del [`README`](../../apps/ecommerce-enterprise/README.md). Resumen: el bundle ya no contiene `process.env`; payment-service ya no escribe ficheros de log ni registra la firma HMAC; `EnvValidatorService` exige `PAYMENT_WEBHOOK_URL` pública (salvo mock de desarrollo); `nx run-many --target=lint --all` pasa en 9/9 proyectos con 0 errores.

---

## 1. Línea base verificada

| Comprobación | Comando | Resultado |
|---|---|---|
| Build producción (7 proyectos) | `npx nx run-many --target=build --configuration=production --projects=...` | ✅ OK (46 s; 6 de 8 tareas desde caché de Nx) |
| Lint frontend | `npx nx run ecommerce-frontend:lint` | ❌ **156 errores**, 254 warnings |
| Lint backend | `nx run-many --target=lint --projects=ecommerce-backend,product-service,...` | ❌ **Sin target `lint`** en los 6 proyectos de backend |
| Volumen | — | 388 archivos fuente, 191 specs |
| Tipado | — | 283 usos de `any`, 41 `!` (non-null), 61 `console.*` |
| Cobertura | — | Sin `coverageThreshold` en ningún `jest.config.ts` |

Desglose de los 156 errores de lint del frontend:

| Regla | Errores | Comentario |
|---|---|---|
| `@angular-eslint/template/label-has-associated-control` | 83 | Accesibilidad de formularios |
| `@angular-eslint/prefer-inject` | 16 | Migración a `inject()` |
| `@angular-eslint/template/click-events-have-key-events` | 15 | Accesibilidad |
| `@angular-eslint/template/interactive-supports-focus` | 14 | Accesibilidad |
| `@typescript-eslint/no-empty-function` | 14 | Specs y stubs |
| `@typescript-eslint/no-inferrable-types` | 5 | Cosmético |
| otros (`eqeqeq`, `no-empty`, `no-useless-escape`, lifecycle) | 9 | Cosmético |

> El CI (`ci.yml`) ejecuta `nx run-many --target=lint --all`, pero como el backend no define `lint`, **hoy no se valida ni una línea de NestJS**. El job pasa solo si el frontend pasa, y hoy no pasa.

> **Actualización 11/12/2026:** `nx run-many --target=lint --all` → **9/9 proyectos, 0 errores** (frontend incluido). La tabla anterior se conserva como línea base histórica del 10/12/2026.

---

## 2. Hallazgos

### 🔴 Crítico — rompe producción o expone datos

**C1. El bundle de producción del frontend no arranca en el navegador** — `frontend/src/environments/environment.prod.ts:6`
```ts
enzonaPublicKey: (process.env['ENZONA_PUBLIC_KEY'] as string) || '',
```
Verificado en el artefacto real: `dist/.../browser/chunk-*.js` contiene literalmente `process.env.ENZONA_PUBLIC_KEY`, no hay polyfill ni `define` en `frontend/project.json`. En el navegador `process` no existe → `ReferenceError` al evaluar el módulo → la app SSR pinta el HTML pero **el cliente no hidrata**. Es un fallo de arranque, no una degradación.

- **✅ Resuelto (11/12/2026):** eliminado `enzonaPublicKey` de `environment.prod.ts` y `environment.ts`. Verificado en `dist/apps/ecommerce-enterprise/frontend/browser`: 0 coincidencias de `process.env`, `ENZONA_PUBLIC_KEY` y `enzonaPublicKey`.

**C2. Logging a fichero bloqueante con datos sensibles** — `payment-service/src/app/payment.service.ts` (37 llamadas), `logging.utils.ts`, `app.controller.ts:107-113`
- `logToConsoleAndFile()` usa `fs.writeFileSync` en cada petición (crear pago, webhook) → bloquea el event loop.
- Escribe en ruta relativa `logs/enzona-debug.log` (líneas 432 y 727): sin rotación, en el FS efímero del contenedor.
- Vuelca el **DTO completo del webhook, el body crudo y la firma HMAC** (`console.log('[WEBHOOK DEBUG] x-signature:', signature)`), es decir, credenciales de verificación de pagos a disco y stdout.
- Además duplica `console.log` con el mismo contenido.
- **✅ Resuelto (11/12/2026):** eliminado `logging.utils.ts` y sus 37 llamadas. Los logs usan el logger estructurado (`this.logger` → `JsonLoggerService`) y solo incluyen identificadores/estados; nunca firma, body crudo, DTO completo ni metadata. Añadido test de regresión en `payment.service.spec.ts`.

**C3. `notify_url` puede apuntar a `localhost`** — `payment.service.ts:198`
```ts
const base = (process.env.BACKEND_URL ?? 'http://localhost:3000')...
```
Si falta `PAYMENT_WEBHOOK_URL`, EnZona recibe una URL no pública y el pago nunca se confirma. Debe fallar al arrancar, no degradar en silencio.

- **✅ Resuelto (11/12/2026):** `EnvValidatorService.validarWebhookPago()` exige `PAYMENT_WEBHOOK_URL` absoluta y pública (http/https; rechaza `localhost`, `127.0.0.1`, `0.0.0.0`, `::1` y `*.local`) y solo la omite con `ENZONA_MOCK=true` y `NODE_ENV !== 'production'`. Definida en `.env.staging`, `.env.production`, `k8s/configmap.yaml` y `docker-compose.yml`. Specs del validador creadas y en verde (34 tests).

**C4. No hay lint en backend y el frontend no pasa lint** — ver §1
Sin red de seguridad estática, cualquier refactor es a ciegas.

- **✅ Resuelto (11/12/2026):** target `lint` (`@nx/eslint:lint`) añadido a los 6 proyectos backend, con `lintFilePatterns` en gateway y product-service para no lintar proyectos anidados. Corregidos los errores pendientes de backend y frontend. `nx run-many --target=lint --all` → 9/9 proyectos, 0 errores; los warnings (`any`, variables sin usar) no bloquean.

### 🟠 Alto — riesgo operativo y de mantenibilidad

**A1. `payment.service.ts`: 2.384 líneas en una clase** (`CrearPagoDto`, wallet, Transfermóvil, QR, webhook, verificación, reembolsos, conciliación Odoo). Mezcla de niveles: construcción de payload, llamada a pasarela, persistencia, máquina de estados y eventos.

**A2. `frontend/.../admin/admin.service.ts`: 1.050 líneas y ~70 métodos** (órdenes, usuarios, roles, productos, inventario, cupones, envíos, conciliación, analítica, QR estático). Es un *god service* con cachés y mapas de nombres incluidos.

**A3. `inventory-service/inventory-sync.service.ts`: 1.325 líneas** con solo 9 métodos públicos y ~1.200 líneas de helpers privados: consultas locales, sincronización Odoo, deducción por pago, reservas, reintentos y CSV.

**A4. `order-service/analytics.service.ts`: 1.190 líneas** (KPIs, series diarias/mensuales, embudo, top categorías, insights y SQL crudo).

**A5. Componentes gigantes con template inline**
- `frontend/.../checkout/checkout.component.ts`: 1.147 líneas
- `frontend/.../admin/admin-order-detail.component.ts`: 1.240 líneas

**A6. El gateway consulta tablas de otros servicios con SQL crudo**
- `backend/src/app/users/users.service.ts:281,307` → `FROM orders`
- `backend/src/app/reconciliation/reconciliation.service.ts:481` → `FROM payments`
Rompe la propiedad del dato (order-service y payment-service son los dueños) y acopla el esquema: cualquier migración de esos servicios puede romper el gateway.

**A7. `EnvValidatorService` valida poco** — `libs/env-validator/src/env-validator.service.ts`
Exige `PORT`, `DB_PASSWORD`, JWT, Odoo y EnZona, pero **no** `PAYMENT_WEBHOOK_URL`, `DB_HOST`, `REDIS_HOST`, `CORS_ORIGINS` (esto último sí está en `main.ts`) ni las URLs de servicios internos. Un despliegue con `notify_url` vacía arranca “correctamente”.
- **Parcial (11/12/2026):** ya se exige `PAYMENT_WEBHOOK_URL` pública; siguen sin validarse `DB_HOST`, `REDIS_HOST`, `CORS_ORIGINS` y las URLs internas.

**A8. Sin umbrales de cobertura** — 191 specs es una buena base, pero sin `coverageThreshold` el refactor puede bajar la cobertura sin que nadie lo note.

### 🟡 Medio — deuda que encarece cada cambio

**M1. i18n monolítico** — `core/i18n/translations/es-cu.ts`: 1.447 líneas en un único objeto, un solo idioma, sin carga diferida.
**M2. Dos carpetas de servicios en el frontend** — `src/app/services/` (cart, order, payment, product, user) y `src/app/core/services/` (auth, analytics, review, shipping, tracking, SEO…). La misma capa en dos sitios.
**M3. Tipado laxo** — 283 `any` + 41 `!.`; en `payment.service.ts` hay dos interfaces idénticas (`EnzonaPagoResponse` y `TransfermovilPagoResponse`) copiadas campo a campo.
**M4. Duplicación de contratos entre gateway, servicios y frontend** — no existe `libs/contracts`; los DTOs y enums de estado de orden viven por triplicado.
**M5. `product-service` no está aislado** — su `project.json` está en `backend/services/project.json` y arrastra todo `services/src`, compartiendo proyecto Nx con el resto de servicios.
**M6. Documentación desfasada** — `README.md` es correcto en versiones (Angular 20.3 / Nest 11), pero [`2026-05-08-pendientes-produccion-ecommerce.md`](./2026-05-08-pendientes-produccion-ecommerce.md) describe 25 problemas de mayo/2026 de los que la mayoría ya están resueltos (outbox en PostgreSQL, `synchronize:false`, health checks reales, SSL `rejectUnauthorized:true`, sin fallbacks `change-this`). Induce a error en cualquier auditoría futura.

### 🔵 Bajo

- `payment.service.ts:493-495` deja `console.log` de depuración en el camino caliente. **✅ Resuelto con C2 (11/12/2026).**
- `ci.yml` usa el flag legacy `--prod` en lugar de `--configuration=production`.
- `frontend/src/server.ts:40` mantiene `BACKEND_URL || 'http://localhost:3000'` (aceptable en SSR, pero debería registrar advertencia).

---

## 3. Plan por fases

Cada fase deja el sistema **funcionando y verificable**. Orden pensado para que la fase 1 elimine riesgo real antes de invertir en estructura.

| Fase | Contenido | Esfuerzo | Criterio de aceptación |
|---|---|---|---|
| **0. Guardarraíles** | Añadir target `lint` a los 6 proyectos backend; arreglar los 156 errores del frontend (83 son accesibilidad de `<label>`); añadir `coverageThreshold` incremental | 1 día | `nx run-many --target=lint --all` en verde y ejecutándose en CI |
| **1. Seguridad y datos** (C1–C3, A7) | Quitar `process.env` del entorno de navegador (inyección en build o config servida por API); sustituir `logToConsoleAndFile` por `JsonLoggerService` con redacción de `signature`/`authorization`; exigir `PAYMENT_WEBHOOK_URL` en `EnvValidatorService` | 1 día | Bundle sin `process.*`; ningún log con firma ni body crudo; el servicio no arranca sin `notify_url` pública; tests de `EnvValidator` |
| **2. `payment.service`** (A1) | Extraer: `EnzonaPayloadBuilder`, `PaymentGatewayClient`, `PaymentRepository`, `WebhookProcessor`, `RefundService`, `PaymentReconciliationService` | 2–3 días | Comportamiento idéntico con los specs existentes como red; cada clase < 400 líneas; sin cambios de endpoint |
| **3. Panel admin** (A2, A5) | Partir `admin.service.ts` por dominio (`AdminOrdersService`, `AdminUsersService`, `AdminCatalogService`, `AdminAnalyticsService`…); extraer subcomponentes de `admin-order-detail` (cabecera, líneas, pagos, documentos, historial) | 2–3 días | Componentes < 400 líneas; servicios < 300; specs del panel en verde |
| **4. Inventario y analítica** (A3, A4) | `InventoryQueryService`, `OdooStockSyncService`, `PaymentStockService`, `StockRetryService`; separar en analítica el cálculo del SQL | 2 días | Misma salida de endpoints; tests de deducción y reintentos en verde |
| **5. Desacoplar el gateway** (A6) | Mover las consultas de `orders`/`payments` a los servicios dueños (endpoint interno autenticado con `service-auth`) y dejar el gateway como orquestador | 3–5 días | Gateway sin SQL sobre tablas ajenas; contratos públicos intactos |
| **6. Limpieza** (M1–M5, bajos) | Dividir i18n por namespace; unificar carpetas de servicios; `libs/contracts`; aislar `product-service`; actualizar/archivar el doc de pendientes | 2–3 días | Sin `any` nuevos; `libs/contracts` usado por gateway y frontend |

> **Estado del plan (11/12/2026):** fase 0 completada en su parte de lint (backend + frontend, 0 errores); `coverageThreshold` sigue pendiente. Fase 1: C1–C3 completados; de A7 solo se añadió la validación de `PAYMENT_WEBHOOK_URL`. Fases 2–6 sin empezar.

### Verificación de cada fase
```bash
npx nx run-many --target=lint --all
npx nx run-many --target=test --projects=ecommerce-backend,product-service,order-service,payment-service,inventory-service,notification-service,ecommerce-frontend
npx nx run-many --target=build --configuration=production --projects=<afectados> --skip-nx-cache
```
> Nota: el build de esta auditoría reutilizó caché en 6 de 8 tareas. Para una verificación real de una fase, usar `--skip-nx-cache`.

---

## 4. Lo que NO se toca

- Rutas y verbos de la API pública (`/api/v1/*`).
- Forma de los DTOs de entrada/salida y códigos de estado.
- Contrato del webhook de EnZona y la firma HMAC.
- Estructura de las tablas y migraciones existentes (solo se añaden índices si una fase lo justifica).

---

## 5. Riesgos del plan

| Riesgo | Mitigación |
|---|---|
| Partir `payment.service` altera la máquina de estados | Tests de caracterización sobre los specs actuales antes de mover código; no cambiar nombres de estado |
| Tocar el gateway puede romper permisos | Los guards van antes del proxy: mover la consulta, no el control de acceso |
| Refactor de accesibilidad (83 errores) infla el diff | Hacerlo en la fase 0, aislado del refactor funcional |
| Cambios de esquema en fase 5 | Endpoints internos nuevos, sin migraciones destructivas |
