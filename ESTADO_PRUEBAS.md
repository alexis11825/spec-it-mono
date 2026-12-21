# ESTADO_PRUEBAS.md — Fase 3: Calidad y pruebas

**Fecha de ejecución:** 19/12/2026
**Entorno:** Windows 11, Node/Yarn local, PostgreSQL (5432) y Redis (6379) locales, sin `ENZONA_MOCK`.
**Alcance:** ítems 3.1 a 3.5 del plan de la Fase 3.

---

## Resumen ejecutivo

| # | Acción | Estado |
|---|--------|--------|
| 3.1 | Suite completa ejecutada y registrada | ✅ 200 suites / 2.140 tests, 0 fallos, 7 saltados (2m 42s) |
| 3.2 | Umbral de cobertura en CI (60 % global / 80 % en servicios de dinero) | ✅ Mecanismo activo en todos los proyectos; brecha documentada en 4 métricas |
| 3.3 | Cobertura de las 6 rutas de dinero (≥ 1 test por ruta) | ✅ Cubiertas a nivel de servicio y de controlador |
| 3.4 | Pruebas de contrato gateway ↔ microservicios | ✅ `gateway-contracts.spec.ts` (12 tests) |
| 3.5 | Smoke E2E de staging en un solo comando | ✅ `yarn smoke:e2e` + job `smoke-staging` en CI |

---

## 3.1 — Ejecución de la suite completa

**Comando (equivalente a CI):**

```bash
npx nx run-many --target=test --all --parallel=3 --coverage
```

**Resultado final:** todas las tareas en verde.

| Proyecto | Suites | Tests | Tiempo | Resultado |
|---|---|---|---|---|
| service-auth | 1 | 11 | 11,1 s | ✅ |
| observability | 2 | 6 | 13,5 s | ✅ |
| env-validator | 2 | 52 | 13,0 s | ✅ |
| payment-service | 7 | 159 | 38,9 s | ✅ |
| inventory-service | 6 (1 skip) | 45 (3 skip) | 36,6 s | ✅ |
| order-service | 27 | 262 | 80,8 s | ✅ |
| notification-service | 7 | 75 | 33,3 s | ✅ |
| shared-models | 1 | 1 | 4,9 s | ✅ |
| product-service | 14 | 102 | 52,1 s | ✅ |
| ecommerce-frontend | 79 | 826 | 45,9 s | ✅ |
| ecommerce-backend (gateway) | 54 | 601 (4 skip) | 62,1 s | ✅ |
| **Total** | **200** | **2.140 (7 skip)** | **2m 42s** | **✅ 0 fallos** |

**Notas de la ejecución:**

- **Primera ejecución (baseline, 19/12/2026):** 11 proyectos, 261 suites, 2.734 tests.
  Hubo **1 fallo** en `env-validator`: el test *«debe exigir PAYMENT_WEBHOOK_URL si no estamos en mock de desarrollo»* fallaba porque la shell local tenía `ENZONA_MOCK=true` exportado (el validador omite la comprobación en modo mock). Re-ejecutado sin esa variable: **52/52 en verde**. CI no define `ENZONA_MOCK`, así que el fallo era un artefacto del entorno local, no del código.
- **Gateway:** el target `test` de `ecommerce-backend` incluía además los 61 specs de los microservicios (su `testMatch` cubría `<rootDir>/services/**`), duplicando la ejecución y contaminando su cobertura con ficheros de otros proyectos. Se añadieron `testPathIgnorePatterns` y `coveragePathIgnorePatterns` para `<rootDir>/services/`: el gateway pasó de 120 suites / 210 s a **54 suites / 62 s**, midiendo solo su propio código.
- Los 7 tests saltados son preexistentes (`describe.skip`/condicionales); no se han tocado en esta fase.
- La primera ejecución completa tardó 4m 46s; tras excluir del gateway los specs duplicados de servicios, la ejecución final tardó **2m 42s**.

**Para reproducir un solo spec** (regla del proyecto): `--testPathPattern` **no** aísla un spec en `nx test`; usar `-t "<nombre del test>"` o ejecutar Jest directo con el config del proyecto:

```bash
npx jest --config jest.config.ts src/app/app.controller.spec.ts   # desde el directorio del proyecto
```

---

## 3.2 — Umbrales de cobertura en CI

**Mecanismo:** `coverageThreshold.global` en cada `jest.config.ts` + el job `test` del CI, que ejecuta
`npx nx run-many --target=test --all --parallel=3 --coverage`. Jest devuelve código de salida ≠ 0 si
alguna métrica baja del umbral → el job falla → **el pipeline falla por debajo del umbral**.

**Reporte:** se añadió `text-summary` a `jest.preset.js` para que el resumen de cobertura aparezca en
consola y en los logs de CI (antes solo se generaba HTML). `scripts/coverage-summary.ps1` extrae los
totales de los informes HTML por proyecto.

**Política aplicada:** objetivo del plan (60 % global; 80 % en payment/order/inventory) donde la
cobertura medida lo alcanza; en las métricas por debajo se fija un **ratchet** (suelo = valor medido)
para que no bajen, y la brecha queda listada abajo. Ningún umbral se bajó respecto al valor anterior.

| Proyecto | Stmts | Branch | Funcs | Lines | Umbral (S/B/F/L) | Objetivo | Brecha |
|---|---|---|---|---|---|---|---|
| payment-service | 75,2 | 61,7 | 57,1 | 78,2 | 72 / 59 / 52 / 75 | 80 | −4,8 / −18,3 / −22,9 / −1,8 |
| order-service | 83,6 | 64,7 | 72,6 | 84,1 | 80 / 64 / 72 / 81 | 80 | ✅ / −15,3 / −7,4 / ✅ |
| inventory-service | 44,5 | 20,5 | 40,4 | 45,9 | 44 / 20 / 40 / 45 | 80 | −35,5 / −59,5 / −39,6 / −34,1 |
| ecommerce-backend | 75,2 | 57,2 | 69,1 | 76,7 | 72 / 57 / 63 / 73 | 60 | ✅ (solo branches −2,8) |
| notification-service | 81,6 | 71,0 | 64,4 | 81,2 | 77 / 66 / 60 / 77 | 60 | ✅ |
| product-service | 92,6 | 71,0 | 88,9 | 93,6 | 70 / 60 / 60 / 71 | 60 | ✅ |
| ecommerce-frontend | 71,1 | 43,2 | 59,3 | 72,2 | 68 / 43 / 59 / 69 | 60 | ✅ / −16,8 / −0,7 / ✅ |
| env-validator | 93,3 | 87,7 | 100 | 96,6 | 91 / 86 / 95 / 93 | 60 | ✅ |
| observability | 81,1 | 60,7 | 68,8 | 80,0 | 78 / 60 / 66 / 77 | 60 | ✅ |
| service-auth | 95,7 | 86,7 | 50,0 | 100 | 60 / 60 / 50 / 60 | 60 | ✅ / ✅ / −10 / ✅ |
| shared-models | 100 | 100 | 100 | 100 | 95 / 95 / 95 / 95 | 60 | ✅ |

**Brechas pendientes de cerrar hasta el objetivo** (el umbral ya impide retroceder):

1. `inventory-service` → 80 %: el mayor hueco (branches 20,5 %). Requiere tests de `inventory-sync.service.ts`
   (deducción de stock, reservas, DLQ, sincronización Odoo).
2. `payment-service` → 80 %: branches/functions (61,7 / 57,1). Los flujos de QR estático y polling son los
   principales candidatos.
3. `order-service` → 80 %: branches 64,7 y functions 72,6 (statements y lines ya cumplen).
4. `ecommerce-backend` → 60 %: branches 57,2 (módulo `app/roles` sin tests: 0 % de branches).
5. `ecommerce-frontend` → 60 %: branches 43,2 (componentes de admin/checkout).
6. `service-auth` → 60 %: functions 50 %.

---

## 3.3 — Las 6 rutas de dinero

Todas tienen como mínimo un test a nivel de servicio **y** de controlador. Los tests nuevos están en
`payment-service/src/app/app.controller.spec.ts` (7 tests añadidos) y en los specs existentes.

| # | Ruta | Tests (archivo › nombre) |
|---|------|--------------------------|
| 1 | Crear orden | `order.controller.spec.ts` › *crear › debería ejecutar CrearOrdenCommand con usuario autenticado*; `crear-orden.handler.spec.ts`; `crear-orden.command.spec.ts`; contrato: *Crear orden (gateway → order-service)* |
| 2 | Aplicar cupón | `coupon.controller.spec.ts` › *aplicar*; `coupon.service.spec.ts`; contrato: *Aplicar cupón* |
| 3 | Crear pago | `payment.service.spec.ts` › *crearPago* (12 tests); `app.controller.spec.ts` › *crearPago (POST /payments/create)* (2); contrato: *Crear pago* |
| 4 | Webhook OK | `payment.service.spec.ts` › *procesarWebhook* (webhook completado, doble verificación, outbox `payment.completed`, idempotencia); `app.controller.spec.ts` › *webhook — pago completado*; contrato: *Webhook EnZona OK* |
| 5 | Webhook KO | `payment.service.spec.ts` › *webhook con status=failed publica payment.failed, NO payment.completed*; *doble verificación que cambia completed→failed*; `app.controller.spec.ts` › *webhook — pago fallido*; contrato: *Webhook EnZona KO* |
| 6 | Reembolso | `payment.service.spec.ts` › *refund* y *refundManual* (EnZona, evento `payment.refunded`, transición atómica); `app.controller.spec.ts` › *refundPago* y *refundManualPago*; contrato: *Reembolso* |

Tests relevantes en verde: payment-service 159, order-service 262, gateway contrato 12.

---

## 3.4 — Pruebas de contrato gateway ↔ microservicios

**Archivo:** `apps/ecommerce-enterprise/backend/src/app/contracts/gateway-contracts.spec.ts` (12 tests).

**Cómo funciona:** importa los **DTOs reales** de cada microservicio (no copias) y:

1. Invoca el controlador de proxy del gateway con un payload canónico y captura lo que se reenvía.
2. Valida el payload reenviado contra el DTO del servicio con el **mismo pipe** del gateway
   (`whitelist + forbidNonWhitelisted + transform`).
3. Fija también el contrato de **respuesta** (p. ej. `paymentId`/`status`/`redirectUrl` del pago,
   `valid`/`sufficient` del stock, `received` del webhook).

**Consecuencia:** si un DTO de un microservicio elimina un campo que el gateway reenvía, añade un campo
obligatorio o cambia un tipo, el spec falla en CI antes de llegar a staging. Incluye un test guardián
que verifica que el contrato es estricto (un payload sin campos obligatorios es rechazado).

Rutas cubiertas: crear orden, aplicar cupón, crear pago, webhook OK, webhook KO, reembolso,
mock-complete y validar stock.

---

## 3.5 — Smoke E2E de staging (un solo comando)

**Script:** `scripts/smoke-e2e.ts` · **Comando:** `yarn smoke:e2e`

```bash
SMOKE_BASE_URL=https://staging.ejemplo.com \
SMOKE_EMAIL=admin@ejemplo.com \
SMOKE_PASSWORD=... \
yarn smoke:e2e
```

**Flujo (9 pasos, falla con código ≠ 0 en el primer error):**

1. `/health` del gateway + captura de la cookie CSRF.
2. `POST /api/v1/auth/login` → exige rol **admin** (mock-complete lo requiere).
3. `GET /api/v1/products/with-stock` → elige un producto con stock ≥ 1 y precio > 0.
4. `GET /api/v1/inventory/:productId` → stock inicial.
5. `POST /api/v1/orders` (recogida, 1 unidad, `x-idempotency-key`).
6. `POST /api/v1/payments/create` (EnZona mock).
7. `POST /api/v1/payments/mock-complete` (webhook simulado; `ENZONA_MOCK=true`).
8. Poll `GET /api/v1/orders/:id` hasta `status = paid` (saga de Redis Streams).
9. Poll `GET /api/v1/inventory/:productId` hasta que el stock baje de 1 unidad.

Si falla después de crear la orden, intenta cancelarla (limpieza best-effort).

**CI:** job `smoke-staging` en `.github/workflows/ci.yml`, `needs: deploy-staging`, se ejecuta tras cada
despliegue a `main`. Requiere los secretos `SMOKE_EMAIL` y `SMOKE_PASSWORD` (usuario admin de staging);
usa `STAGING_URL` y espera hasta 150 s a que `/health` responda.

**Estado de verificación:** el script compila (`tsc`) y valida sus variables (sale con código 2 si
faltan credenciales). **No se ha ejecutado contra staging desde esta máquina** porque no hay acceso al
entorno ni servicios locales levantados; la primera ejecución real será la del job de CI tras el
próximo despliegue (o manualmente con el comando de arriba).

---

## Cómo reproducir todo

```bash
# 1. Suite completa con cobertura (igual que CI)
yarn test:coverage

# 2. Resumen de cobertura por proyecto (Windows)
powershell -ExecutionPolicy Bypass -File scripts/coverage-summary.ps1

# 3. Spec de contratos (gateway)
cd apps/ecommerce-enterprise/backend
npx jest --config jest.config.ts src/app/contracts/gateway-contracts.spec.ts

# 4. Smoke E2E (staging o local con los servicios arriba)
SMOKE_BASE_URL=http://localhost:3000 SMOKE_EMAIL=admin@local SMOKE_PASSWORD=... yarn smoke:e2e
```