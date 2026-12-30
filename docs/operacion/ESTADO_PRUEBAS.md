# ESTADO_PRUEBAS.md — Fase 3: Calidad y pruebas

**Fecha de ejecución:** 19/12/2026 (actualizaciones: 21/12/2026 `inventory-service` al 80 %; 22/12/2026 suite completa en verde y objetivos de cobertura cumplidos; 23/12/2026 verificación en CI remoto; 24/12/2026 PR #2/#3/#4 fusionados, CI en paralelo, suite e2e del gateway completa y smokes locales de E2E/Odoo/EnZona verificados).
**Entorno:** Windows 11, Node/Yarn local, PostgreSQL (5432) y Redis (6379) locales, sin `ENZONA_MOCK` (el smoke E2E del 22/12/2026 se ejecutó con el stack local levantado y `ENZONA_MOCK=true`).
**Alcance:** ítems 3.1 a 3.5 del plan de la Fase 3.

---

## Resumen ejecutivo

| # | Acción | Estado |
|---|--------|--------|
| 3.1 | Suite completa ejecutada y registrada | ✅ 210 suites / 2.663 tests, 0 fallos, 7 saltados |
| 3.2 | Umbral de cobertura en CI (60 % global / 80 % en servicios de dinero) | ✅ Objetivo alcanzado en los 11 proyectos (medido el 22/12/2026); umbrales subidos a los valores medidos |
| 3.3 | Cobertura de las 6 rutas de dinero (≥ 1 test por ruta) | ✅ Cubiertas a nivel de servicio y de controlador |
| 3.4 | Pruebas de contrato gateway ↔ microservicios | ✅ `gateway-contracts.spec.ts` (12 tests) |
| 3.5 | Smoke E2E de staging en un solo comando | ✅ Ejecutado 9/9 en local (22/12 y 24/12/2026, `ENZONA_MOCK=true`); job `smoke-staging` listo para CI |

---

## 3.1 — Ejecución de la suite completa

**Comando (equivalente a CI):**

```bash
npx nx run-many --target=test --all --parallel=3 --coverage
```

**Resultado final:** todas las tareas en verde.

| Proyecto | Suites | Tests | Tiempo | Resultado |
|---|---|---|---|---|
| service-auth | 2 | 18 | 13,2 s | ✅ |
| observability | 2 | 6 | 13,2 s | ✅ |
| env-validator | 2 | 52 | 12,3 s | ✅ |
| payment-service | 10 | 343 | 40,3 s | ✅ |
| inventory-service | 8 (1 skip) | 219 (3 skip) | 37,5 s | ✅ |
| order-service | 27 | 302 | 75,7 s | ✅ |
| notification-service | 7 | 75 | 30,9 s | ✅ |
| shared-models | 1 | 1 | 8,1 s | ✅ |
| product-service | 14 | 102 | 45,8 s | ✅ |
| ecommerce-frontend | 82 | 906 | 51,4 s | ✅ |
| ecommerce-backend (gateway) | 55 | 639 (4 skip) | 93,2 s | ✅ |
| **Total** | **210** | **2.663 (7 skip)** | **~2m 30s** | **✅ 0 fallos** |

> **Actualización 22/12/2026:** ejecución completa (`--coverage --skip-nx-cache`): **210 suites / 2.663 tests / 0 fallos / 7 saltados**. Se añadieron tests de cobertura en payment (+184), order (+40), gateway (+38), frontend (+80), service-auth (+7) e inventory (+174), y se corrigieron los 3 specs que habían dejado 7 fallos (zona horaria en `analytics.service.ts`, doble carga de puntos de recogida y fallbacks en checkout, mock de `File`/`FormData` en admin).
>
> **Actualización 21/12/2026:** `inventory-service` pasó de 6 suites / 45 tests a **8 suites / 219 tests**
> (216 en verde, 3 skip de las pruebas que requieren PostgreSQL real) y de 44,5 % a **98,9 % de
> statements** tras añadir `__tests__/inventory-sync-extended.spec.ts`.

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

**Política aplicada:** objetivo del plan (60 % global; 80 % en payment/order/inventory) y, una vez
alcanzado en todos los proyectos, **suelo fijado en el valor medido el 22/12/2026** (ratchet) para que
ninguna métrica baje. Ningún umbral se bajó respecto al valor anterior.

| Proyecto | Stmts | Branch | Funcs | Lines | Umbral (S/B/F/L) | Objetivo | Brecha |
|---|---|---|---|---|---|---|---|
| payment-service | 97,9 | 88,8 | 99,5 | 98,3 | 97,92 / 88,81 / 99,53 / 98,31 | 80 | ✅ (todas ≥ 80) |
| order-service | 91,1 | 85,1 | 88,6 | 91,0 | 91,11 / 85,08 / 88,62 / 90,99 | 80 | ✅ (todas ≥ 80) |
| inventory-service | 98,9 | 91,9 | 93,0 | 98,9 | 98,89 / 91,93 / 92,98 / 98,94 | 80 | ✅ (todas ≥ 80) |
| ecommerce-backend | 87,2 | 71,7 | 79,3 | 87,4 | 87,24 / 71,5 / 79,3 / 87,44 | 60 | ✅ (branches 71,62 en CI Linux) |
| notification-service | 81,6 | 71,0 | 64,4 | 81,2 | 81,64 / 71,01 / 64,4 / 81,15 | 60 | ✅ |
| product-service | 92,6 | 71,0 | 88,9 | 93,6 | 92,62 / 70,97 / 88,88 / 93,6 | 60 | ✅ |
| ecommerce-frontend | 80,5 | 60,1 | 72,5 | 81,7 | 80,46 / 60,1 / 72,53 / 81,72 | 60 | ✅ (branches 60,1) |
| env-validator | 93,3 | 87,7 | 100 | 96,6 | 93,26 / 87,67 / 100 / 96,62 | 60 | ✅ |
| observability | 81,1 | 60,7 | 68,8 | 80,0 | 81,11 / 60,65 / 68,75 / 80 | 60 | ✅ |
| service-auth | 100 | 96,7 | 100 | 100 | 100 / 96,66 / 100 / 100 | 60 | ✅ |
| shared-models | 100 | 100 | 100 | 100 | 100 / 100 / 100 / 100 | 60 | ✅ |

**Estado frente al objetivo (medición del 22/12/2026):** los **11 proyectos cumplen el objetivo**
(60 % global; 80 % en payment, order e inventory) en las cuatro métricas y el `coverageThreshold` de
cada uno está fijado en el valor medido; la suite completa con cobertura vuelve a pasar con esos
umbrales. En el runner Linux de CI el gateway mide 71,62 % de branches, por lo que su suelo quedó en
**71,5 %** (margen de 0,19 pp sobre el peor caso, siempre muy por encima del objetivo de 60 %).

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

Tests relevantes en verde: payment-service 343, order-service 302, inventory-service 219, gateway contrato 12.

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
5. `POST /api/v1/orders` (recogida, 1 unidad, `x-idempotency-key`); espera a que la saga la confirme (reserva de inventario).
6. `POST /api/v1/payments/create` (EnZona mock, con `x-idempotency-key`; el mock devuelve `transaction_uuid` y `links`).
7. `POST /api/v1/payments/mock-complete` (webhook simulado; CSRF y `ENZONA_MOCK=true`).
8. Poll `GET /api/v1/orders/:id` hasta `status = paid` (saga de Redis Streams).
9. Poll `GET /api/v1/inventory/:productId` hasta que el stock baje de 1 unidad.

Si falla después de crear la orden, intenta cancelarla (limpieza best-effort).

**CI:** job `smoke-staging` en `.github/workflows/ci.yml`, `needs: deploy-staging`, se ejecuta tras cada
despliegue a `main`. Requiere los secretos `SMOKE_EMAIL` y `SMOKE_PASSWORD` (usuario admin de staging);
usa `STAGING_URL` y espera hasta 150 s a que `/health` responda.

**Estado de verificación:** **ejecutado el 22/12/2026 contra el stack local**
(`SMOKE_BASE_URL=http://localhost:3000`, `ENZONA_MOCK=true`, admin `admin@tienda.com`):
**9/9 pasos OK en 6 s** — orden #234 (`draft` → `paid`), pago #76 (`pending` → `completed`),
producto 1 «PROD-100» con stock 21 → 20 en `inventory_items`. La ejecución destapó y corrigió dos
fallos del script: faltaba `x-idempotency-key` en `POST /payments/create` y el `csrf: true` en
`POST /payments/mock-complete`. **Pendiente la ejecución contra staging real vía CI** (`smoke-staging`,
`needs: deploy-staging`): desde esta máquina `staging.ecommerce.cu` no resuelve por DNS y no hay
repositorio remoto, así que el job aún no se ha estrenado.

> **Actualización 24/12/2026:** ejecutado de nuevo en local con **9/9 pasos OK** (42,8 s): orden #242
> `paid`, pago #84 completado en mock, stock del producto 1 de 16 → 15. El stack habitual (3000–3005)
> no tenía `ENZONA_MOCK=true` (el paso 7 devolvía 403), así que se levantaron temporalmente
> `payment-service` en `:3103` con `ENZONA_MOCK=true` y gateway en `:3100` con
> `PAYMENT_SERVICE_URL=http://localhost:3103`; los procesos temporales se detuvieron y la contraseña
> original del admin quedó restaurada.

### Smokes Odoo y EnZona (24/12/2026)

- **Odoo:** `yarn odoo:smoke` ✅ (2,27 s, `uid=2`, 3 productos, 2 socios, 3 órdenes de venta);
  `yarn odoo:smoke2` ✅ (4,35 s, ubicación `AL4/Existencias/Estanteria A`, almacenes con existencias).
- **EnZona:** no existe script `enzona:smoke`; la comprobación disponible es
  `yarn conciliacion:enzona` (solo lectura) ✅ exit 0: 26 pagos completados / 26 órdenes pagadas y
  **15 diferencias históricas conocidas** (9 montos discrepantes, 2 órdenes pagadas sin pago,
  2 pagos sin referencia y 2 pagos con orden `cancelled`). Con `--strict` devuelve **exit 1** por
  esas diferencias, tal como se espera.

---

## Verificación en CI remoto (23/12/2026)

El workflow `.github/workflows/ci.yml` en el PR de la rama `004-web-user-dashboard` quedó en verde en la cadena de calidad:

- **SAST (Semgrep)**: se eliminaron los 2 hallazgos bloqueantes —hash bcrypt de ejemplo en `scripts/init-db.sql` (se retiró el INSERT; los usuarios los crea `SeedService`) y petición HTTP local de Chrome DevTools en `take-screenshot-devtools.js` (marcada `nosemgrep` por ser CDP local de desarrollo)—.
- **Lint** ✅ y **Test** ✅: la suite completa con cobertura pasa en el runner Linux con los 11 umbrales (`ecommerce-backend` branches queda en 71,62 % con suelo 71,5 %).
- **E2E** ✅: se corrigieron las rutas de `AppModule` en 12 specs, `scripts/init-e2e-db.ts` sincroniza el esquema de `ecommerce_test`, los e2e de microservicios validan `GET /health` en su puerto (3001–3005) y el job ejecuta cada proyecto con su `PORT`.
- Orden verificado: `Dependency Audit` → `SAST` → `Lint` → `Test` → `E2E` ✅.

**Actualización 24/12/2026 — PR #2, #3 y #4 fusionados en `main` (`8909d8b`):**

- **PR #2 (`7a73d05`):** suite e2e del gateway reparada (12 `*.e2e-spec.ts` habilitados, helper CSRF,
  login verificado y este seed con MFA, microservicios 3001–3005 en el job E2E, tolerancia a BD e2e
  vacía y Dockerfiles a `node:24-alpine`). Local: **13 suites / 119 tests en verde**.
- **PR #3 (`8909d8b`):** corregidos specs erróneos de `notifications` (contra notification-service
  real), `pickup-locations` (200 con cuerpo vacío), y `checkout-flow`/`inventory-deduction`
  (`X-Idempotency-Key` + `201`).
- **PR #4 (`e5d60f0`):** `Lint`, `SAST`, `Test`, `E2E` y `Build` corren en paralelo sobre el mismo
  commit; solo `Docker` y los deploys conservan dependencias. La branch protection sigue exigiendo
  los 6 checks en verde.

**Actualización 28/12/2026 — smoke E2E local y remoto por túnel:**

- **Local (gateway temporal `:3100`, payment-service `:3103` con `ENZONA_MOCK=true` y
  `TZ=America/New_York`):** `yarn smoke:e2e` **9/9** — orden #250 → `paid`, pago #94, stock 15→14.
- **Por túnel SSH reversible** (`ssh -R 80:127.0.0.1:3100 nokey@localhost.run` a través del proxy
  Psiphon con `ProxyCommand` Node/HTTP CONNECT): **9/9** — orden #251 → `paid`, pago #95, stock
  14→13.
- **CI `workflow_dispatch` con `smoke_url`:** run `52410411562`, job `Smoke E2E Remoto` **success**
  (9/9 desde el runner de GitHub a través del túnel al gateway local). El primer intento (run
  `52409554722`) falló en el paso 5 con `fetch failed` instantáneo: socket keep-alive cerrado por el
  túnel; `request()` en `scripts/smoke-e2e.ts` ahora reintenta hasta 3 veces ante error de red
  (PR #20).
- **Trampa de husos (payment-service):** sin `TZ=America/New_York` el webhook mock se rechaza con
  `Webhook fuera de ventana temporal: pago #93 creado hace 60 min (máximo 60 min)` y la orden nunca
  pasa a `paid` (PostgreSQL en America/New_York vs Windows en UTC-4; ver `PROBLEMAS_COMUNES.md`).
- **Túnel:** el túnel de `localhost.run` (tier gratuito) **rota de subdominio** y estrangula el
  ancho de banda; para CI conviene disparar el `workflow_dispatch` justo después de verificar
  `GET <url>/health` → 200.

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

# 4. Smoke E2E (staging o local con los servicios arriba; en local el payment-service debe correr con ENZONA_MOCK=true y TZ=America/New_York)
SMOKE_BASE_URL=http://localhost:3000 SMOKE_EMAIL=admin@tienda.com SMOKE_PASSWORD=... yarn smoke:e2e

# 5. Suite e2e del gateway (13 suites / 119 tests)
npx jest --config apps/ecommerce-enterprise/backend-e2e/jest.config.ts

# 6. Smokes de Odoo y conciliación EnZona
yarn odoo:smoke
yarn odoo:smoke2
yarn conciliacion:enzona
yarn conciliacion:enzona --strict   # exit 1 mientras existan diferencias
```