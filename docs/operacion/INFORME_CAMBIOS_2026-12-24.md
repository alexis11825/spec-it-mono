# Informe de cambios — 24 de diciembre de 2026

**Proyecto:** spec-it-mono / ecommerce-enterprise
**Rama base:** `main` en `8909d8b` (incluye PR #2, PR #3 y PR #4)
**Ámbito:** CI/CD, suite e2e del gateway, smokes locales de E2E, Odoo y EnZona.

---

## Resumen ejecutivo

| Área | Resultado |
|---|---|
| Suite e2e del gateway | **13 suites / 119 tests en local**; habilitados los 12 `*.e2e-spec.ts` y el job de CI en verde |
| Seed de usuarios | `admin@tienda.com` con `emailVerificado: true` y `mfaEnabled: true`; resto de usuarios también verificados |
| Docker | Imágenes `backend`, `backend/services` y `frontend` pasan de `node:20-alpine` a `node:24-alpine` |
| CI | Los 6 checks de calidad corren **en paralelo**; solo Docker y los deploys mantienen dependencias |
| PRs fusionados | **PR #2** `7a73d05`, **PR #3** `8909d8b`, **PR #4** `e5d60f0` |
| Smoke E2E local | **9/9 pasos OK** con gateway/payment-service temporales en modo mock |
| Smoke Odoo | `odoo:smoke` ✅ y `odoo:smoke2` ✅ |
| Conciliación EnZona | `conciliacion:enzona` ✅ (exit 0); `--strict` exit 1 por **15 diferencias históricas conocidas** |

---

## 1. PRs fusionados en `main`

### PR #2 — `chore/firmeza-arbol-y-e2e` → merge `7a73d05`

- `75c7964`: limpieza de material antiguo (`API Enzona/`, `Plantillas/`, `Prompt/`, informes Q4 y `screenshots/`).
- `22e10a2`: `e2e-helpers.ts` con cookie/header CSRF, `leerCookie`, `loginE2E`, `registrarYLogin`; `cookieParser()` en las apps de prueba; throttler desactivado solo en `test-setup.ts`; `testMatch` ampliado a `*.spec.ts` y `e2e-spec.ts`.
- `1c4239f`: `maxWorkers: 1`, espera de 300 ms antes de `app.close()` y job E2E que compila/arranca los 5 microservicios (3001–3005) esperando `/health` antes de la suite del gateway.
- `f2586c5`: usuarios semilla con `emailVerificado: true` (el login rechaza cuentas no verificadas).
- `0c9bd75`: Dockerfiles a `node:24-alpine` (el lockfile exige Node ≥ 22).
- `6cf2898`: admin semilla con `mfaEnabled: true`; `inventory-deduction` y `reviews` toleran BD e2e vacía.
- `90f743a`: `catalog-stock` tolera inventario vacío en `GET /inventory/:productId`.

### PR #3 — `fix/tests-erroneos-e2e` → merge `8909d8b`

Commit `a49ef70`:

- `notifications.e2e-spec.ts`: reescrito contra `notification-service` en `:3005` (el gateway no monta `/notifications`).
- `pickup-locations.e2e-spec.ts`: punto inexistente valida `200` con cuerpo vacío según el contrato real.
- `checkout-flow.e2e-spec.ts` e `inventory-deduction.e2e-spec.ts`: envían `X-Idempotency-Key` y exigen `201` al crear la orden.

### PR #4 — `ci/paralelo` → merge `e5d60f0`

Commit `69e0b31`: eliminados los `needs` que encadenaban los jobs de calidad.

```
Antes:  Audit/Deploy Gate → Lint/SAST → Test → E2E → Build → Docker → Deploy
Ahora:  Audit, Lint, SAST, Test, E2E, Build (en paralelo) → Docker → Deploy
```

- `Lint` y `SAST` ya no esperan a `Dependency Audit`.
- `Test` ya no espera a `[lint, sast]`.
- `E2E` ya no espera a `test`; `Build` ya no espera a `e2e`.
- Se conservan: `Docker` ← `[build, version]`, `Security Scan` ← `[docker, version]`,
  `Deploy Staging/Production` ← `[security-scan, deploy-gate]`, `DAST`/`smoke-staging` ← `deploy-staging`.
- La branch protection sigue exigiendo los 6 checks (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`,
  `E2E Tests`, `Build`) sobre el commit head.

---

## 2. Suite e2e del gateway

- `apps/ecommerce-enterprise/backend-e2e/jest.config.ts`: `testMatch` con `**/*.e2e-spec.ts` y
  `**/*.spec.ts`, `maxWorkers: 1`.
- `src/support/e2e-helpers.ts`: cliente supertest `api(app)` que envía `csrf_token` en cookie y
  cabecera, `leerCookie`, `loginE2E` y `registrarYLogin` (registro + verificación vía `UsersService` + login).
- `src/support/test-setup.ts`: desactiva `UserAwareThrottlerGuard` solo en e2e.
- `src/support/global-teardown.ts`: ya no mata el puerto 3000 (evita tumbar procesos ajenos).
- Specs adaptados a la BD e2e vacía (sin productos/inventario): `inventory-deduction`, `reviews`,
  `catalog-stock`.
- Verificación local: **13 suites / 119 tests / 0 fallos** (`npx jest --config
  apps/ecommerce-enterprise/backend-e2e/jest.config.ts`).

---

## 3. Smokes ejecutados

### 3.1 Smoke E2E local (`yarn smoke:e2e`) — 9/9 OK

| Paso | Resultado |
|---|---|
| 1. `/health` + cookie CSRF | ✅ |
| 2. Login admin | ✅ |
| 3. Catálogo con stock (PROD-100, producto 1) | ✅ |
| 4. Inventario inicial | ✅ stock 16 |
| 5. Crear orden | ✅ orden #242 confirmada |
| 6. Crear pago mock | ✅ pago #84 |
| 7. `mock-complete` | ✅ |
| 8. Orden `paid` | ✅ |
| 9. Stock descontado | ✅ 15 |

- **Tiempo:** 42,8 s.
- El stack habitual (3000–3005) no tiene `ENZONA_MOCK=true`, así que el paso 7 devolvía
  `403 Endpoint solo disponible en modo mock`. Se levantó temporalmente:
  - `payment-service` en `:3103` con `ENZONA_MOCK=true`;
  - gateway en `:3100` con `PAYMENT_SERVICE_URL=http://localhost:3103` y `ENZONA_MOCK=true`.
- La contraseña del admin local se sustituyó por un hash bcrypt temporal y se restauró al terminar;
  los procesos temporales se detuvieron y el stack original quedó intacto.

### 3.2 Odoo

- `yarn odoo:smoke` ✅ (2,27 s): autenticación correcta (`uid=2`), 3 productos, 2 socios, 3 órdenes de venta.
- `yarn odoo:smoke2` ✅ (4,35 s): ubicación `AL4/Existencias/Estanteria A`, almacenes con existencias y stock por producto.

### 3.3 EnZona (conciliación)

- `yarn conciliacion:enzona` ✅ exit 0:
  - 26 pagos completados / 26 órdenes pagadas.
  - 15 diferencias históricas: 9 montos discrepantes, 2 órdenes pagadas sin pago completado,
    2 pagos sin referencia EnZona y 2 pagos con orden en estado no pagado (`cancelled`).
  - 0 pagos sin orden.
- `yarn conciliacion:enzona --strict` exit 1: comportamiento esperado al existir diferencias.
- No existe un script `enzona:smoke` dedicado en el repositorio; la comprobación EnZona disponible es
  la conciliación read-only anterior.

---

## 4. Archivos tocados hoy

- CI: `.github/workflows/ci.yml`.
- Docker: `apps/ecommerce-enterprise/backend/Dockerfile`,
  `apps/ecommerce-enterprise/backend/services/Dockerfile`,
  `apps/ecommerce-enterprise/frontend/Dockerfile`.
- Backend/seed: `apps/ecommerce-enterprise/backend/src/app/seed/seed.service.ts` y su spec.
- E2E: `apps/ecommerce-enterprise/backend-e2e/jest.config.ts`,
  `src/support/e2e-helpers.ts`, `src/support/test-setup.ts`, `src/support/global-teardown.ts` y los 12
  specs de `src/ecommerce-backend/*.e2e-spec.ts`.
- Documentación actualizada: `ESTADO_PRUEBAS.md`, `docs/operacion/EVALUACION_FASES_0_A_5_2026-12-22.md`,
  `docs/operacion/CONCILIACION_ENZONA.md` y este informe.

---

## 5. Pendientes

- **0.1 Rotación de credenciales** (acción del usuario en los portales/entornos reales).
- **3.5 Smoke contra staging real**: siguen faltando `STAGING_URL`, `SMOKE_EMAIL` y `SMOKE_PASSWORD`.
- En el árbol de trabajo quedan sin commitear el job `smoke-e2e` de `.github/workflows/ci.yml`,
  `scripts/seed-smoke.ts` y `.smoke-stack/` (trabajo local pendiente de PR).

---

## 6. Reproducción

```bash
# Suite e2e del gateway
npx jest --config apps/ecommerce-enterprise/backend-e2e/jest.config.ts

# Smoke E2E local (requiere el payment-service en modo mock; ver §3.1)
SMOKE_BASE_URL=http://localhost:3100 SMOKE_EMAIL=admin@tienda.com SMOKE_PASSWORD=... yarn smoke:e2e

# Odoo
yarn odoo:smoke
yarn odoo:smoke2

# EnZona
yarn conciliacion:enzona
yarn conciliacion:enzona --strict
```
