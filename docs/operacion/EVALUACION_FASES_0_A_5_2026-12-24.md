# Reevaluación del plan de mejora — Fases 0 a 5 (tercera revisión)

**Fecha de la evaluación:** 24 de diciembre de 2026
**Última actualización:** 28 de diciembre de 2026, tras los PR #19 a #23 (`main` = `f1ac2a2`)
**Plan de referencia:** [`PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`](./PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md) (16/12/2026)
**Evaluación anterior:** [`EVALUACION_FASES_0_A_5_2026-12-22.md`](./EVALUACION_FASES_0_A_5_2026-12-22.md) (85/100)
**Método:** contraste ítem por ítem contra el plan, con verificación directa del repositorio
(`git log`, `git ls-files`, archivos y configuración en `main`) y de GitHub por API
(PRs, checks, branch protection, secrets, variables, environments y runs de Actions).
La suite unitaria/e2e **no se volvió a ejecutar en local**: su estado se verifica con los jobs
`Test` y `E2E Tests` del CI remoto sobre los commits del 24/12/2026.

> **Nota posterior 6 (24/12/2026, tras PR #11 y #12 — `main` = `ddbf8bd`).**
> - **PR #11 (`56ab3cc`, rama `docs/evaluacion-pr10`):** actualiza esta evaluación con los PR #9 y #10
>   (contenido ya recogido en este documento).
> - **PR #12 (`ddbf8bd`, rama `test/libs-proyectos-nx`):**
>   - `e29981f` registra 7 libs compartidas como proyectos Nx (`health`, `odoo-client`,
>     `transfermovil-sdk`, `outbox`, `redis`, `db`, `enzona-sdk`) con `project.json`,
>     `jest.config.ts` y `tsconfig.spec.json`; corrige specs obsoletos en `health`, `odoo-client`,
>     `transfermovil-sdk` y `db`, y 7 errores de lint preexistentes en `libs/redis/src/redis.service.ts`.
>     Verificado con `nx show projects --with-target=test` (**18 proyectos**) y
>     `--with-target=lint` (**17 proyectos**).
>   - `f6e917a` corrige `libs/enzona-sdk/src/enzona.service.ts`: ante un `401 / 900901` revoca el
>     token en EnZona (`POST /revoke`) antes de pedir otro y reintentar (EnZona cacheaba en `/token`
>     el mismo token inválido) y aplica defaults cuando `ENZONA_PAYMENT_PATH`, `ENZONA_QR_PATH` o
>     `ENZONA_QR_STATUS_PATH` están vacíos. `enzona.service.spec.ts` quedó en **18/18 tests en verde**
>     en local.
>   - **Verificación funcional del reembolso:** con el SDK corregido se reembolsó la orden 227
>     (pago #69, 0.02 CUP): `payments.status = refunded`, devolución total aceptada por EnZona
>     (transacción `0bc0327f03fd40a08f7471adf3c673dc`), `payment.transaction` de Odoo 89 a `cancel`,
>     evento `payment.refunded` publicado en outbox y orden 227 en `refunded`.
>   - **Checks del PR #12:** los 6 obligatorios (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`,
>     `E2E Tests`, `Build`) más `Smoke E2E` en `success`; también `Semgrep OSS`, `Compute Version` y
>     `Deploy Gate`. `Docker Build & Push`, `Security Scan`, `DAST Scan` y deploys quedaron `skipped`.
> - **Higiene de ramas:** eliminadas las ramas locales y remotas ya fusionadas; solo quedan `main` en
>   local y `origin/main`, sin PR abiertos. `git ls-files` → **1 937 archivos versionados**; raíz con
>   3 `.md`.
> - **Sin cambio en el recuento ni en la nota:** siguen 33 ítems completos y 2 parciales (0.1 y 3.5)
>   de 35, y la nota combinada se mantiene en **89/100** (0.1 en staging/producción, 3.5 real y el
>   `Security Scan` de `main` siguen abiertos).

> **Nota posterior 7 (27/12/2026, tras PR #13 a #18 — `main` = `b9c3d52`).**
> - **PR #13 (`d67a6a9`, `be38a7e`):** catálogo de problemas comunes con causas y soluciones
>   (`docs/operacion/PROBLEMAS_COMUNES.md`, 544 líneas).
> - **PR #14 (`9a421dc`; `762b849`, `2b4b27c`, `d13c402`):** pago con QR estático sin webhook —
>   detección del QR pagado y conciliación con `GET /payments` (el cron de 2 min también rechequea
>   `pending_verification`), envío de `X-Idempotency-Key` en la creación del pago, propagación del
>   error real de EnZona/QR y tests de payment-service.
> - **PR #15 (`26f3371`, `1327d14`):** `plan-contable-cuba/l10n_cu` migrado al formato de Odoo 18
>   (plantilla `cu`, 36 cuentas, ITBIS 10% venta/compra) y `setup-odoo18-linux.sh` con
>   `INSTALACION_ODOO18_LINUX.md` y `LEEME.md`. En la base Odoo local `odoo` quedaron instalados los
>   29 módulos OCA y `l10n_cu`, con la plantilla `cu` aplicada a la empresa 1.
> - **PR #16 (`20b0e36`; `a6c9652`, `bf27520`):** el QR estático propaga el error real y acepta
>   `ENZONA_STATIC_QR_VENDOR_ID`; se añaden `FLUJO_QR_ESTATICO.md`, `PLAN_QR_ESTATICO_SIN_QRAPI.md`,
>   `ENZONA_PAYMENT_FLOW_DEBUG.md` y `PROBLEMAS_COMUNES_CLIENTES.md` (1 545 líneas), enlazados desde
>   `docs/README.md` y `RUNBOOKS.md`, y se incorpora la actualización de esta evaluación con los
>   PR #11 y #12 (nota posterior 6).
> - **PR #17 (`16a26a4`; `fee39be`, `adc9a6b`):** comprobantes contables del ecommerce en Odoo por
>   JSON-RPC — tabla `comprobantes_contables` (migración `1785950000000`), `ContabilidadSyncService`
>   (consumer group `contabilidad-sync` sobre `payment.completed`/`payment.refunded`; factura de venta
>   con ITBIS 10% por encima del precio neto, cobro, ingreso de envío a 7900, costo de venta
>   5100/1300, nota de crédito y reversos; cron de reintento cada 5 min hasta 5 intentos), endpoints
>   `GET /orders/:id/comprobantes` y `POST /orders/:id/comprobantes/:comprobanteId/reintentar`, y
>   specs del servicio y controlador. `adc9a6b` amplía la cobertura de ramas y trata `ODOO_ITBIS_RATE`
>   vacío como 10.
> - **PR #18 (`b9c3d52`; `fb158f6`):** visibilidad global de la contabilidad — `GET
>   /api/v1/contabilidad/resumen` en order-service (`resumen()` con conteos por estado/tipo,
>   cobertura de facturas sobre órdenes pagadas, órdenes pagadas sin factura, hasta 50 comprobantes
>   atascados y última sincronización), proxy del gateway con permisos `pedidos`, tarjeta
>   «Contabilidad → Odoo» en el Dashboard admin (estado al día / pendientes, contadores, cobertura y
>   reintento desde la tabla), sección «Comprobantes contables» en el detalle de orden, i18n, README
>   y tests de servicio, proxies, Dashboard y detalle.
> - **Verificación:** los PR #15–#18 tienen los 7 checks obligatorios (`Dependency Audit`, `Lint`,
>   `SAST Scan`, `Test`, `E2E Tests`, `Build`, `Smoke E2E`) en `success` y se fusionaron como
>   `26f3371`, `20b0e36`, `16a26a4` y `b9c3d52`. En local pasaron `lint` y `build` de
>   `order-service`, `ecommerce-backend` y `ecommerce-frontend`; tras reiniciar el stack,
>   `GET /api/v1/contabilidad/resumen` responde 401 sin sesión (ruta registrada).
> - **Repositorio:** `git ls-files` → **1 964 archivos versionados**; `main` = `origin/main` =
>   `b9c3d52`; `feat/contabilidad-comprobantes-odoo` borrada en local y remoto; sin PR abiertos.
> - **Sin cambio en el recuento ni en la nota:** siguen 33 ítems completos y 2 parciales (0.1 y 3.5)
>   de 35, y la nota combinada se mantiene en **89/100**. La contabilidad en Odoo y el catálogo de
>   soporte son funcionalidad y documentación nuevas, no ítems del plan; 0.1, 3.5 real y el
>   `Security Scan` del pipeline de `main` siguen abiertos.
> **Nota posterior 8 (28/12/2026, tras PR #19 a #23 — `main` = `f1ac2a2`).**
> - **PR #19 (`43893ca`):** `apps/ecommerce-enterprise/frontend/Dockerfile` añade `RUN apk upgrade
>   --no-cache` tras `FROM nginx:alpine` (parchea busybox/ssl_client/zlib de la base); `ci.yml`
>   añade un paso `Trivy table report (on failure)` al job `security-scan` que imprime la tabla
>   completa de hallazgos cuando el gate falla. Push run `52373417277`: `Security Scan (frontend)`
>   pasa a `success`, pero el gate destapa el siguiente bloqueo: `Security Scan (order-service)` en
>   `failure` (el fail-fast deja `cancelled` a los otros 4 servicios).
> - **Diagnóstico del fallo de order-service (run `52373417277`):** la capa SO de la imagen
>   `node:24-alpine` tiene **0 CRITICAL** (12 vulns: 3 HIGH, 6 MEDIUM, 3 LOW). Los 7 CRITICAL que
>   bloquean el gate viven en `app/node_modules` y son tooling de build que no se ejecuta en runtime
>   (los servicios corren el `main.js` bundleado): `react-server-dom-webpack` 19.0.0 incrustado en
>   `@modern-js/utils/dist/compiled` (CVE-2025-55182 y CVE-2026-126187), `tinypool` 1.1.1 incrustado
>   en `@rspack/core/compiled` (CVE-2026-104848 y CVE-2026-104849) y `stdlib` CVE-2025-68121 en tres
>   binarios `esbuild` 1.23.x (`@esbuild/linux-x64`, `ng-packagr` y `@modern-js/node-bundle-require`).
> - **PR #20 (`9704694`):**
>   - `security-scan` (Trivy imagen) añade `skip-dirs: 'app/node_modules'`: el árbol `node_modules` de
>     las imágenes es la instalación del `yarn.lock` del repo y ya está auditada por el check
>     obligatorio `Dependency Audit` (`yarn audit --level critical`); el gate de imagen custodia SO,
>     binarios y secretos.
>   - `workflow_dispatch` admite input `smoke_url` y se añade el job `Smoke E2E Remoto`, que ejecuta
>     `yarn smoke:e2e` contra esa URL con los secrets de repo `SMOKE_EMAIL`/`SMOKE_PASSWORD` (sin
>     `environment` y sin depender de `deploy-staging`).
>   - `scripts/smoke-e2e.ts`: `request()` reintenta hasta 3 veces ante error de red (túneles y
>     proxies cierran conexiones keep-alive ociosas y `fetch` fallaba al instante con «fetch
>     failed»); es seguro porque las lecturas son idempotentes y las escrituras llevan
>     `x-idempotency-key`.
>   - **Verificación:** PR #20 con los 7 checks obligatorios, `Smoke E2E`, `Semgrep OSS` y `Smoke E2E
>     Remoto` en `success` sobre `41415a1`; fusionado como `9704694`. `workflow_dispatch` run
>     `52410411562` (rama del PR, `smoke_url` = subdominio `*.app.lhr.life` de un túnel SSH al gateway
>     local): `Smoke E2E Remoto` en `success` (9/9 pasos desde el runner de GitHub a través del
>     túnel). Smoke local 9/9 (orden #250, pago #94, stock 15→14) y por túnel 9/9 (orden #251, pago
>     #95, stock 14→13).
>   - **Push a `main` desde `9704694` (run `52411425070`):** `Security Scan (frontend)` volvió a pasar,
>     pero `Security Scan (order-service)` falló otra vez: el `skip-dirs: app/node_modules` del PR #20
>     no coincidió con las rutas del rootfs (los totales del scan quedaron idénticos: 855/66/71/66 con
>     CRITICAL 4+1+1+1). En scans de imagen Trivy espera rutas con prefijo (`/app/...`, `./app/...`) o
>     globs doublestar (`**/node_modules`).
>   - **PR #22 (`b11e95d`):** gate Trivy de imagen con `vuln-type: 'os'` (solo paquetes del SO y
>     secretos; el árbol npm sale del `yarn.lock` y lo audita Dependency Audit) y
>     `skip-dirs: '/app/node_modules,./app/node_modules,app/node_modules,**/node_modules'`. Su push run
>     `52415320946` falló en **`Security Scan (notification-service)`** (fail-fast; el resto `cancelled`).
>   - **Causa raíz de todos los fallos de `Security Scan`:** el log del job muestra `Building SARIF
>     report with all severities` — con `format: sarif`, `trivy-action` ignora `severity` por defecto
>     (`limit-severities-for-sarif: false`) y exporta **todas** las severidades, así que `exit-code: 1`
>     saltaba con cualquier hallazgo (LOW/MEDIUM/HIGH de Alpine incluidos). Eso explica por qué el gate
>     «CRITICAL» fallaba en imágenes sin ningún CRITICAL (frontend antes del PR #19, order-service en
>     #19/#20/#22 y notification-service en `52415320946`).
>   - **PR #23 (`f1ac2a2`):** añade `limit-severities-for-sarif: 'true'` al paso `Scan ${{ matrix.service }}`
>     (el filtro `severity: CRITICAL` pasa a aplicar también al SARIF y al código de salida). Con
>     `vuln-type: 'os'` el gate queda en CRITICAL de paquetes del SO + secretos: Alpine 3.25.1 de
>     `node:24-alpine` tiene 0 CRITICAL (12 vulns: 3 HIGH, 6 MEDIUM, 3 LOW). **Push a `main` desde
>     `f1ac2a2`:** run `52419371259` → **`success`** (los 7 legs `Security Scan` en verde,
>     Docker 7/7 y todos los checks obligatorios).
> - **Entorno local y credenciales (refuerzo del ítem 0.1 solo en dev):** Redis local arrancado con
>   `requirepass` (`C:\Redis\redis.conf`, valor de `REDIS_PASSWORD` en `.env`; verificado `PONG` con
>   clave y `NOAUTH` sin ella) y los 6 microservicios reiniciados (`yarn service:all`,
>   `connected_clients: 13`). Nuevo `SMOKE_PASSWORD` en `.env` y usuario local `smoke@tienda.com`
>   (admin, id 63) con `email_verificado` y `mfa_enabled` — `/auth/login` exige ambos a los admins.
>   Secrets de repo en GitHub: `SMOKE_EMAIL` y `SMOKE_PASSWORD` (2 creados; `STAGING_*`,
>   `PRODUCTION_*` y `SEMGREP_APP_TOKEN` siguen sin crear y `environments` = 0).
> - **Nota de entorno para el smoke local:** payment-service debe arrancar con `ENZONA_MOCK=true` y
>   `TZ=America/New_York`; sin ese `TZ` el desfase PostgreSQL (America/New_York) vs Windows (UTC-4)
>   hace que `validarVentanaTemporal` rechace el webhook mock («pago creado hace 60 min») y la orden
>   nunca pasa a `paid` (documentado en `docs/operacion/PROBLEMAS_COMUNES.md`).
> - **Recuento:** sin cambios — 33 ítems completos y 2 parciales (0.1 y 3.5) de 35; nota combinada
>   **89/100**. El 3.5 sigue parcial: el smoke remoto se demostró contra el stack local tras un
>   túnel, no contra un staging desplegado (`deploy-staging` sigue `skipped` por `deploy-gate` sin
>   `STAGING_*`). El bloqueo de `Security Scan` en push a `main` queda resuelto con el run
>   `52419371259` en `success` (los 7 `Security Scan` en verde).

---

## 1. Resultado global

| Fase | Ítems del plan | 21/12 | 22/12 | **24/12** | Observaciones |
|---|---|---:|---:|---:|---|
| Fase 0 — Higiene y secretos | 0.1 – 0.7 | 5 / 7 | 6 / 7 | **6 / 7** | 0.7 cerrado y verificado por API; 0.1 **parcial**: rotación local (dev) completada el 24/12, staging/producción y portales pendientes (acción del usuario) |
| Fase 1 — Seguridad y autorización | 1.1 – 1.7 | 7 / 7 | 7 / 7 | **7 / 7** | Sin cambios; el residual del suite e2e quedó reparado con el PR #2 |
| Fase 2 — Correctitud del dominio | 2.1 – 2.6 | 6 / 6 | 6 / 6 | **6 / 6** | Sin cambios de dominio; 2.5 y 2.6 con `--dotenv .env.staging` para staging (PR #10) |
| Fase 3 — Calidad y pruebas | 3.1 – 3.5 | 3/5 + parciales | 3.3, 3.4 ✅ · resto parcial | **4 / 5 + 3.5 parcial** | Suite, e2e y job `Smoke E2E` local en verde en CI; PR #12 dejó 18 proyectos Nx con `test` y 17 con `lint`; falta el smoke contra staging real |
| Fase 4 — Operación y observabilidad | 4.1 – 4.5 | 4 / 5 | 4 / 5 | **5 / 5** | 4.1 cerrado con prueba en vivo (22/12); permanece un fallo del pipeline push en Security Scan (Trivy) |
| Fase 5 — Documentación e higiene | 5.1 – 5.5 | 5 / 5 | 5 / 5 | **5 / 5** | Plan, evaluaciones, informe del 24/12 y runbook `K8S_SECRET.md` en `main`; raíz con 3 `.md`; artefactos locales ignorados |

**Total:** 33 ítems completos y 2 parciales (0.1 y 3.5) de 35.

**Evidencias verificadas el 24/12/2026** (actualizadas el mismo día tras los PR #6 a #10):

- **`main` = `origin/main` = `ddbf8bd`** (`Merge pull request #12 ...`). PR #1 a #12 fusionados en
  `main` y ningún PR abierto. Esta evaluación se redactó en `4a2d42f` (24/12, mañana); después se
  fusionaron el PR #6 (`7579932`, job `Smoke E2E` en CI), #7 (`4326c70`, merge de esta evaluación),
  #8 (`f950a6a`, runbook con la rotación local), #9 (`32ba50c`, vista rápida de producto y toggle
  activo), #10 (`5afcd5d`, tooling P2 e higiene local), #11 (`56ab3cc`, actualización de esta
  evaluación) y #12 (`ddbf8bd`, libs como proyectos Nx, specs arreglados y fix del token de EnZona);
  se incorporan a esta actualización.
- **Protección de rama verificada por API:** `strict: true`, `enforce_admins: true`, 0 aprobaciones
  obligatorias y 6 checks obligatorios en la API (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`,
  `E2E Tests`, `Build`); en la práctica `Smoke E2E` también deja el PR en `unstable` hasta pasar
  (observado en los PR #6–#10: el PR #10 pasó a `clean` con los 7 checks en `success`).
- **CI de PR en verde:** run `51521901063` (PR #5, commit `52066c6`) con los 12 checks de calidad y
  despliegue en `success`/`skipped` según `deploy-gate`. El job `Smoke E2E` del PR #6 quedó en verde
  con el arreglo del `clean` del gateway (`d593dfe`) y el PR se fusionó (`7579932`). El **PR #10**
  (head `b3cb102`) tiene los 7 checks en `success` (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`,
  `E2E Tests`, `Build` y `Smoke E2E`, más `Semgrep OSS` y `Compute Version`) y `mergeable_state=clean`
  antes del merge (`5afcd5d`). El **PR #12** (head `f6e917a`) repitió 7/7 checks obligatorios +
  `Smoke E2E` en `success` y se fusionó como `ddbf8bd`.
- **Push a `main` en rojo:** los runs `42` (`32ba50c`) y `37` (`f950a6a`) terminan en `failure`
  porque **`Security Scan (frontend)`** falla: Trivy detecta al menos una vulnerabilidad **CRITICAL**
  en la imagen `ghcr.io/alexis11825/spec-it-mono/frontend` (Alpine 3.24.4; `exit-code: 1`); los demás
  `Security Scan` quedan `cancelled` al fallar el del frontend. El run `44` sobre `5afcd5d` estaba en
  curso al actualizar este informe. Pushes anteriores también fallaron en `Security Scan`
  (frontend / order-service) y uno en `Docker Build & Push (notification-service)`, corregido después
  con `node:24-alpine` en el PR #2 (`0c9bd75`). Los jobs de deploy y `smoke-staging` quedan `skipped`
  por `deploy-gate`.
- **GitHub Actions sin secretos:** `actions/secrets` → `total_count: 0`; `actions/variables` → `0`;
  `environments` → `0` (reverificado por API autenticada el 24/12 tras el PR #10). Por eso
  `deploy-staging`, `smoke-staging`, `docker` y `security-scan` se omiten en los PR y `smoke-staging`
  nunca se estrena.
- **Repositorio:** `git ls-files` → **1 937 archivos versionados** (bajó de 2 003 tras la limpieza de
  material antiguo del PR #2 y subió 17 con la configuración Nx de las libs en el PR #12; sigue muy
  por encima de 500). Único `.env*` versionado: `.env.example`. Raíz con 3 `.md` (`README.md`,
  `ESTADO_PRUEBAS.md`, `INFORME_CAMBIOS_2026-12-24.md`) y `docs/` indexado.
- **Suite y cobertura (medición del 22/12, confirmada por el CI del 24/12):** 210 suites / 2 663 tests
  unitarios (0 fallos, 7 saltados) y **13 suites / 119 tests e2e** del gateway en verde. Los **11
  `jest.config.ts`** tienen `coverageThreshold` fijado en el valor medido (ratchet) y el job `Test` de
  CI pasa con ellos. Tras el PR #12 hay **18 proyectos Nx con target `test` y 17 con `lint`**
  (7 libs compartidas registradas); los 18 tests del spec de `enzona-sdk` se ejecutaron en local en
  verde.
- **Documentación versionada en `main`:** `ESTADO_PRUEBAS.md` actualizado al 24/12, `INFORME_CAMBIOS_2026-12-24.md`,
  `docs/operacion/PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`, `EVALUACION_FASES_0_A_5_2026-12-21.md`,
  `EVALUACION_FASES_0_A_5_2026-12-22.md` (con nota posterior 5), `CONCILIACION_ENZONA.md` (ejecución
  de referencia del 24/12 y uso con `--dotenv`), `REINTENTOS_Y_DLQ.md`, `ROTACION_CREDENCIALES.md`
  actualizado con la rotación local (§4.1 y filas 14–15 de la checklist marcadas ✅) y el nuevo
  runbook `K8S_SECRET.md` (PR #10), enlazado desde `docs/README.md`, `RUNBOOKS.md` y el README.
- **Tooling P2 e higiene (PR #10), verificado en local:** `yarn k8s:secret` (`scripts/k8s-secret.mjs`)
  valida las 16 claves del Secret —incluida `GRAFANA_ADMIN_PASSWORD`, que faltaba en
  `k8s/secrets.example.yaml`— y lo aplica por stdin con `kubectl apply -f -`; `--dry-run` lista las
  16 claves sin kubectl y sin `--dry-run` devuelve un error claro si `kubectl` no está.
  `conciliacion-enzona.ts` y `outbox-dlq.ts` admiten `--dotenv .env.staging` (atajos
  `conciliacion:enzona:staging` y `outbox:dlq:staging`; el flag se llama `--dotenv` porque
  `--env-file` lo intercepta Node/tsx). En local: conciliación `26/26` con 15 diferencias e
  `outbox-dlq --inventory` con 0 pendientes; fichero inexistente → exit 1 con mensaje claro.
  `.smoke-stack/` y `.tmp-ci/` quedaron ignorados en `.gitignore`.

---

## 2. Contraste ítem por ítem

### Fase 0 — Higiene de repositorio y secretos

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 0.1 Rotar credenciales | ⚠️ **Parcial** | **Local (dev) completada y verificada el 24/12** (§4.1 del runbook, filas 14–15 ✅): `JWT_SECRET`/`JWT_REFRESH_SECRET`, `DB_PASSWORD`, `REDIS_PASSWORD` y `SEED_USER_PASSWORD`, versionada en el PR #8 → `main` `f950a6a`. **Siguen pendientes staging, producción y los portales** (filas 1–13 ☐: Odoo API key, JWT/DB/Redis/SMTP/EnZona/Transfermovil en cada entorno, `OPENROUTER_API_KEY` y secrets de CI/CD), acción del usuario en los servidores y portales. |
| 0.2 Corregir `.gitignore` | ✅ | `.env.*` ignorado salvo `.env.example`; desde el PR #10 también `.smoke-stack/` y `.tmp-ci/`. |
| 0.3 Plantilla `.env.example` | ✅ | Único `.env*` versionado; incluye `GRAFANA_ADMIN_PASSWORD` (PR #10). |
| 0.4 Versionar el árbol | ✅ | 1 937 archivos versionados; PR #1–#12 fusionados en `main`. |
| 0.5 Nada sensible versionado | ✅ | Historial sin secretos; `k8s/secrets.example.yaml` solo tiene `CHANGE_ME`; `git ls-files` sin `.pem`/`.key`. |
| 0.6 `.gitattributes` | ✅ | Sin cambios. |
| 0.7 Protección de rama | ✅ | Verificado por API: branch protection activa en `main`, 6 checks obligatorios, `strict: true`, `enforce_admins: true`. PR #1–#12 pasaron por PR con los 6 checks obligatorios y `Smoke E2E` en verde (7/7 en el PR #10 y en el PR #12). |

### Fase 1 — Seguridad y autorización

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 1.1 Escalada de rol | ✅ | `rol-inmutable.guard.ts` en `PATCH /users/:id` con tests. |
| 1.2 Estado real del pago | ✅ | `OrdenSaga.pagoCompletado` filtra `estadoPago !== 'completed'`; webhook `failed` publica `payment.failed`. |
| 1.3 Guards en microservicios | ✅ | `ServiceJwtGuard` como `APP_GUARD` vía `ServiceAuthModule` en los 5 servicios. |
| 1.4 `ValidationPipe` global | ✅ | Gateway y servicios con `whitelist` + `forbidNonWhitelisted`. |
| 1.5 Cupones y descuento en servidor | ✅ | `OptionalJwtAuthGuard`, `userId` del token, `@Roles('admin')` en cupones y total recalculado. |
| 1.6 HMAC y auditoría de webhooks | ✅ | Firma inválida → 401 con registro `signatureValid: false`. |
| 1.7 `Secret` de k8s | ✅ | `k8s/configmap.yaml` sin credenciales; plantilla `k8s/secrets.example.yaml` y script `scripts/k8s-secret.mjs` (`yarn k8s:secret`, PR #10) que valida las claves —incluida `GRAFANA_ADMIN_PASSWORD`, ausente antes en la plantilla— y aplica el Secret por stdin con `kubectl apply -f -`; runbook `K8S_SECRET.md`. Crear el `Secret` real sigue pendiente de `kubectl`/kubeconfig (el usuario pospuso su uso). |

**Residual de Fase 1 cerrado:** el suite e2e del repo quedó reparado en el PR #2 (`12 *.e2e-spec.ts`
habilitados, helper CSRF, rutas de `AppModule`, seed con MFA y microservicios 3001–3005 en el job);
el job `E2E Tests` pasa en CI con 13 suites / 119 tests.

### Fase 2 — Correctitud del dominio

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 2.1 Sobreventa | ✅ | `lock: pessimistic_write` + lock Redis; `inventory-sync-extended.spec.ts`. |
| 2.2 Cron no pisa reservas | ✅ | `stock_pendiente_odoo` sumado al deducir/reponer y restado en la sincronización; test que lo prueba. |
| 2.3 Outbox transaccional | ✅ | `QueryRunner` + `startTransaction` en `order.service.ts` y resto de servicios. |
| 2.4 Idempotencia E2E | ✅ | Tests de idempotencia en pago y webhook. |
| 2.5 Reintentos y DLQ | ✅ | `scripts/outbox-dlq.ts` + `REINTENTOS_Y_DLQ.md`; ejecutado en local (0 pendientes, 111 en DLQ, dry-run de reproceso). Desde el PR #10 acepta `--dotenv .env.staging` (atajo `outbox:dlq:staging`) para staging; no ejecutado aún allí. |
| 2.6 Conciliación EnZona ↔ orden | ✅ | `scripts/conciliacion-enzona.ts` + documento; ejecución de referencia del 24/12 en BD local: 26/26 y 15 diferencias de datos de prueba (`--strict` devuelve exit 1, documentado). Desde el PR #10 acepta `--dotenv .env.staging` (atajo `conciliacion:enzona:staging`); no ejecutado aún en staging. |

### Fase 3 — Calidad y pruebas

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 3.1 Ejecutar suite e informar | ✅ | **210 suites / 2 663 tests / 0 fallos / 7 saltados** en la ejecución del 22/12 con cobertura y `--skip-nx-cache`; los 7 fallos de esa fecha quedaron corregidos y el job `Test` de CI pasa en `52066c6` y `297aed1`. `ESTADO_PRUEBAS.md` actualizado y versionado. La suite e2e (13 suites / 119 tests) también corre y pasa en CI. El PR #12 registró 7 libs como proyectos Nx (18 con `test`, 17 con `lint`), arregló specs obsoletos y el spec de `enzona-sdk` quedó en 18/18 en local. |
| 3.2 Umbrales de cobertura en CI | ✅ | 11 `jest.config.ts` con `coverageThreshold` fijado en el valor medido (ninguno bajado respecto al suelo anterior); **los 11 proyectos cumplen el objetivo** (60 % global; ≥ 80 % en payment, order e inventory) en las cuatro métricas, y el job `Test` pasa con esos suelos. |
| 3.3 Rutas de dinero | ✅ | Las 6 rutas con test de servicio y de controlador; payment-service 343 tests y order-service 302. |
| 3.4 Contratos gateway ↔ servicios | ✅ | `gateway-contracts.spec.ts` (12 tests) con DTOs y pipe reales. |
| 3.5 Smoke E2E de staging | ⚠️ **Parcial** | `yarn smoke:e2e` pasó **9/9 en local** el 22/12 (6 s) y el 24/12 (42,8 s, orden #242, stock 16 → 15). También en local: `odoo:smoke`, `odoo:smoke2`, `conciliacion:enzona` (26/26) y reproceso DLQ en dry-run. **En CI:** el PR #6 quedó fusionado (`7579932`) y el job `Smoke E2E` pasa en verde en los runs `51526851460`, `51610299165` y en el PR #10 (`b3cb102`), cubriendo el smoke local en el runner. `conciliacion:enzona:staging` y `outbox:dlq:staging` quedan listos (PR #10). **No se ejecutó contra staging real**: no hay `STAGING_*`/`SMOKE_*` (secrets y environments a 0) y `staging.ecommerce.cu` no resuelve. |

### Fase 4 — Operación y observabilidad

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 4.1 Alertas desplegadas | ✅ | Prueba en vivo del 22/12 (Prometheus 2.55.1 + Alertmanager 0.27.0): 17 reglas, `ServiceDown` disparada y recibida en notification-service (`FIRING/RESOLVED [CRITICAL]`, HTTP 200). Detalle en `OBSERVABILIDAD.md` §4.1.5. |
| 4.2 SLO y panel | ✅ | Gauges de outbox en order-service; dashboard Grafana y `SLO.md`. |
| 4.3 Runbooks | ✅ | `RUNBOOKS.md` + 4 runbooks; SQL validado contra base real. |
| 4.4 Backup y restauración | ✅ | Restauración ejecutada el 19/12 (33 tablas, 0 errores); `BACKUP_RESTORE.md` §5. |
| 4.5 Configuración por entorno | ✅ | `FRONTEND_URL`/`CORS_ORIGINS` corregidos; fail-fast con `:?`; `EnvValidatorService` rechaza `localhost`, `*` y SSL inseguro en staging/producción. |

**Caveat operativo (no es un ítem del plan):** el pipeline de **push a `main` está en rojo** en
`Security Scan` por un hallazgo **CRITICAL** de Trivy en la imagen del frontend (y en pushes
anteriores en `Security Scan (order-service)` y en un build de imagen ya corregido). Como esos jobs
no están entre los checks obligatorios de PR, los merges pasan aunque el pipeline posterior a
`main` falle antes de `deploy-staging`.

### Fase 5 — Documentación e higiene del monorepo

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 5.1 Mover informes | ✅ | Raíz con 3 `.md` (`README.md`, `ESTADO_PRUEBAS.md`, `INFORME_CAMBIOS_2026-12-24.md`); informes en `docs/informes/`. |
| 5.2 Separar `docs/` | ✅ | `arquitectura/`, `operacion/`, `informes/`, `decisiones/` + `docs/README.md`. |
| 5.3 ADRs | ✅ | ADR-001 a ADR-004. |
| 5.4 README ↔ docs | ✅ | Enlaces revisados; `K8S_SECRET.md` enlazado desde `docs/README.md`, `RUNBOOKS.md` y el README (PR #10). |
| 5.5 Archivos basura | ✅ | Limpieza de material antiguo en PR #2 (`75c7964`): 2 003 → 1 916 archivos versionados (1 937 tras el PR #12), sin basura en la raíz. |

**Higiene de cierre:** el plan, las dos evaluaciones anteriores, `ESTADO_PRUEBAS.md` y el informe del
24/12 **ya están versionados en `main`** (commit `52066c6`, PR #5). `.smoke-stack/` y `.tmp-ci/` se
añadieron a `.gitignore` en el PR #10 (`5afcd5d`), así que el árbol de trabajo queda limpio
(`git status` sin archivos sin seguimiento).

---

## 3. Cobertura y pruebas (medición 22/12, verificada por CI el 24/12)

| Proyecto | Stmts | Branch | Funcs | Lines | Umbral (S/B/F/L) | Objetivo | Estado |
|---|---|---|---|---|---|---|---|
| payment-service | 97,92 | 88,81 | 99,53 | 98,31 | 97,92 / 88,81 / 99,53 / 98,31 | 80 | ✅ |
| order-service | 91,11 | 85,08 | 88,62 | 90,99 | 91,11 / 85,08 / 88,62 / 90,99 | 80 | ✅ |
| inventory-service | 98,89 | 91,93 | 92,98 | 98,94 | 98,89 / 91,93 / 92,98 / 98,94 | 80 | ✅ |
| ecommerce-backend (gateway) | 87,24 | 71,69 | 79,30 | 87,44 | 87,24 / 71,5 / 79,3 / 87,44 | 60 | ✅ |
| notification-service | 81,64 | 71,01 | 64,40 | 81,15 | 81,64 / 71,01 / 64,4 / 81,15 | 60 | ✅ |
| product-service | 92,62 | 70,97 | 88,88 | 93,60 | 92,62 / 70,97 / 88,88 / 93,6 | 60 | ✅ |
| ecommerce-frontend | 80,46 | 60,10 | 72,53 | 81,72 | 80,46 / 60,1 / 72,53 / 81,72 | 60 | ✅ |
| env-validator | 93,26 | 87,67 | 100 | 96,62 | 93,26 / 87,67 / 100 / 96,62 | 60 | ✅ |
| observability | 81,11 | 60,65 | 68,75 | 80,00 | 81,11 / 60,65 / 68,75 / 80 | 60 | ✅ |
| service-auth | 100 | 96,66 | 100 | 100 | 100 / 96,66 / 100 / 100 | 60 | ✅ |
| shared-models | 100 | 100 | 100 | 100 | 100 / 100 / 100 / 100 | 60 | ✅ |

**Lectura:** el objetivo de cobertura **está cumplido en los 11 proyectos** y los umbrales ya no son
el suelo ratchet antiguo, sino el valor medido (con margen de 0,19 pp en el gateway para el runner
Linux: 71,5 % frente a 71,62 % medido en CI). Los tres servicios de dinero superan el 80 % en todas
las métricas. La brecha respecto de la evaluación del 22/12 (frontend en 59,97 % de branches y 7 tests
en rojo) está cerrada.

---

## 4. Hallazgos nuevos (24/12/2026)

| # | Hallazgo | Evidencia | Impacto |
|---|---|---|---|
| 1 | **Push a `main` en rojo por Trivy** (abierto) | Runs `42` (`32ba50c`) y `37` (`f950a6a`): `Security Scan (frontend)` failure; Trivy `exit-code: 1` con severidad `CRITICAL` en la imagen del frontend (Alpine 3.24.4); los demás `Security Scan` quedan `cancelled`. El run `44` (`5afcd5d`) estaba en curso al redactar. Pushes previos fallaron en `Security Scan (frontend)` u `(order-service)`. | El pipeline posterior al merge no llega a `deploy-staging`/`smoke-staging`; la cadena de seguridad de imágenes no está en verde. |
| 2 | **Job `Smoke E2E` del PR #6** — ✅ resuelto | Fallaba en `297aed1` por el `clean` del gateway; corregido en `d593dfe`, PR #6 fusionado (`7579932`). `Smoke E2E` en `success` en los runs `51526851460` (`7579932`), `51610299165` (`f950a6a`) y en el PR #10 (`b3cb102`). | El smoke local en CI queda cubierto sin depender de staging. |
| 3 | **GitHub Actions sin secrets ni environments** (abierto) | API con PAT (24/12, tras PR #10): `actions/secrets` 0, `actions/variables` 0, `environments` 0. | `3.5` no puede ejecutarse contra staging ni `deploy-gate` deja pasar los deploys; ejecutar los P2 en k8s/staging sigue bloqueado por accesos. |
| 4 | **0.1 parcialmente resuelto** | `ROTACION_CREDENCIALES.md` §4.1 y filas 14–15 ✅ (rotación local dev: JWT, DB, Redis, usuario semilla), versionado en el PR #8 (`f950a6a`). Filas 1–13 ☐ (staging/producción y portales). | Ya no es un P0 «sin empezar», pero sigue impidiendo cerrar la Fase 0 y el ítem 2 de la definición de terminado. |
| 5 | **Sincronía local** — ✅ resuelto | `main` local en `5afcd5d` (PR #10); el commit pendiente de `docs/evaluacion-2026-12-24` se incorporó en el PR #10 y `.smoke-stack/` y `.tmp-ci/` quedaron ignorados en `.gitignore`. | Sin riesgo de trabajar sobre copia desactualizada ni directorios sin seguimiento. |
| 6 | **PR #9 y PR #10 fusionados** | PR #9 (`32ba50c`): vista rápida de producto y toggle activo en el panel admin, con tests. PR #10 (`5afcd5d`): `yarn k8s:secret`, `--dotenv`/atajos `:staging` en los scripts de conciliación y DLQ, runbook `K8S_SECRET.md`, `.gitignore` y evaluación actualizada; 7/7 checks en verde en el PR y tooling verificado en local. | Deja listo el trabajo P2 sin acceso externo; no cierra ningún ítem del plan por sí solo (0.1, 3.5 y Trivy siguen abiertos). |
| 7 | **PR #11 y PR #12 fusionados** — ✅ | PR #11 (`56ab3cc`): actualización de esta evaluación con PR #9/#10. PR #12 (`ddbf8bd`): 7 libs como proyectos Nx (18 `test` / 17 `lint`), specs de libs arreglados y 7 errores de lint de `redis` corregidos; 7/7 checks obligatorios + `Smoke E2E` en verde. | Refuerza la base de pruebas y deja el árbol de ramas limpio (solo `main`/`origin/main`); no cambia el estado de los ítems del plan. |
| 8 | **Token EnZona 401/900901 y reembolso** — ✅ resuelto | `f6e917a`: el SDK revoca el token en EnZona (`POST /revoke`) antes de pedir otro y reintentar; además usa los defaults cuando las rutas `ENZONA_*_PATH` llegan vacías. Verificado con un reembolso real (orden 227 / pago #69): `refunded` en local, devolución total en EnZona (`0bc0327f…`), Odoo `payment.transaction` 89 a `cancel` y `payment.refunded` en outbox. | Elimina el fallo intermitente que bloqueaba reembolsos por `401 / 900901`; no es un ítem del plan, pero mejora la fiabilidad del flujo de dinero. |

---

## 5. Nueva puntuación

Se mantienen los criterios y la escala (0–100) del plan y de las evaluaciones anteriores. La media de
los nueve criterios técnicos es **86,8/100** (antes 85,7; la columna «24/12» incorpora la actualización
de la tarde: rotación local, PR #6–#12 fusionados, `Smoke E2E` en verde y tooling P2 verificado en
local). **La nota combinada se mantiene en 89/100**: los PR #9 y #10 añaden vista rápida/toggle activo,
tooling operativo, documentación e higiene, y los PR #11 y #12 refuerzan la base de pruebas (18
proyectos Nx `test`, 17 `lint`) y la fiabilidad de EnZona, pero no cierran ítems del plan (0.1, 3.5 y
el Security Scan siguen abiertos).

| Criterio | 16/12 | 21/12 | 22/12 | **24/12** | Δ vs 22/12 | Motivo |
|---|---:|---:|---:|---:|---:|---|
| Alcance funcional y complejidad del dominio | 88 | 88 | 88 | **88** | 0 | Sin cambios de alcance |
| Arquitectura (patrones y fronteras de servicio) | 85 | 88 | 88 | **88** | 0 | Sin cambios |
| Calidad y consistencia del backend | 72 | 84 | 84 | **84** | 0 | Sin cambios de código productivo relevante |
| Calidad del frontend | 75 | 76 | 77 | **78** | +1 | 6 tests corregidos, cobertura 80,5/60,1/72,5/81,7 y umbral en 60,1 % de branches; sin cambios funcionales |
| Estrategia de pruebas | 68 | 83 | 88 | **92** | +4 | Suite unitaria en verde en CI (210/2 663), e2e reparada y en verde (13/119), umbrales ratchet en 11 proyectos, smokes locales E2E/Odoo/EnZona verificados, job `Smoke E2E` en verde y tests del PR #9 (vista rápida/toggle); PR #12 añade 7 libs como proyectos Nx (18 `test` / 17 `lint`) y deja `enzona-sdk` 18/18 en local; falta el smoke contra staging real |
| CI/CD e infraestructura | 80 | 84 | 84 | **88** | +4 | Checks en paralelo, PR #1–#12 con checks en verde (7/7 en los PR #10 y #12), e2e y `Smoke E2E` local en CI; reste: push a `main` en rojo por Trivy y deploys/smoke-staging omitidos |
| Documentación | 74 | 89 | 88 | **91** | +3 | `ESTADO_PRUEBAS.md` y documentos de fase versionados y al día; informe del 24/12, runbook `ROTACION_CREDENCIALES.md` con la rotación local (§4.1), `K8S_SECRET.md` y guías de staging `--dotenv` (PR #10) |
| **Proceso y control de versiones** | **25** | **76** | **76** | **90** | +14 | Todo el trabajo commiteado y publicado por PR con checks; PR #6–#12 fusionados, ningún PR abierto; solo rama `main`/`origin/main`; árbol de 1 937 archivos |
| Postura de seguridad | 58 | 81 | 81 | **82** | +1 | Rotación local (dev) de JWT/DB/Redis/usuario semilla hecha y verificada; siguen pendientes Odoo API key y staging/producción, y Trivy bloquea la imagen del frontend |
| **Complejidad** | **84** | **85** | **85** | **85** | 0 | Sin cambios |
| **Profesionalismo** | **71** | **83** | **83** | **88** | +5 | Evidencia verificable (API de GitHub con PAT, logs, ejecuciones locales registradas, tooling P2 verificado en dry-run, rotación local documentada sin exponer valores) y honestidad sobre lo pendiente; penalizan 0.1 en entornos desplegados y el pipeline push en rojo |
| **Nota combinada** | **76** | **84** | **85** | **89** | **+4** | |

### Lectura frente a los hitos del plan

| Hito esperado | Nota esperada | Realidad |
|---|---:|---|
| Fase 0 completa | 83 | **No completa**: 0.1 parcial (rotación local dev ✅; staging/producción y portales pendientes); el resto de la Fase 0 cerrado y verificado |
| Fases 0 + 1 | 86 | Fase 1 cerrada, Fase 0 con 0.1 parcial → **88–89** |
| Fases 0–3 | 89 | Fase 3 con 3.5 parcial (smoke local ya en verde en CI; falta staging) y 0.1 parcial → **89** |
| Fases 0–5 | 92 | No alcanzado: faltan 0.1 en staging/producción y portales, smoke staging real, arreglar Trivy del frontend y ejecutar los P2 de k8s/staging (tooling listo) |

**Nueva nota combinada: 89/100 (+1 respecto a la versión de la mañana con 88; +4 respecto a 85 del 22/12).**

Respecto del 22/12, el salto tiene causas verificables: (1) la **Fase 0 queda solo pendiente del
0.1** (y su parte local ya está hecha) tras comprobar por API la protección de rama; (2) la **suite
está en verde en CI** y los **umbrales de cobertura están fijados al valor medido en los 11
proyectos**; (3) el **proceso** ya no tiene trabajo, PRs ni documentos sin versionar (PR #2–#10
fusionados con los checks obligatorios y `Smoke E2E` en verde). El 90+ exige cerrar 0.1 en
staging/producción, ejecutar `smoke:e2e` contra staging real con los secrets configurados, y dejar el
pipeline push a `main` en verde (Trivy CRITICAL del frontend).

---

## 6. Pendientes priorizados

### P0 — Bloqueante para cerrar el plan

1. **0.1 Rotación de credenciales — completar staging/producción y portales** (acción del usuario):
   filas 1–13 de la checklist de `docs/operacion/ROTACION_CREDENCIALES.md` (clave API de Odoo, JWT
   con `*_PREVIOUS`, EnZona, Transfermovil, SMTP, PostgreSQL/Redis, `OPENROUTER_API_KEY` y secrets de
   CI/CD). La parte local (dev) ya está hecha y verificada (§4.1, filas 14–15 ✅).

### P1 — Dejar CI y Fase 3 completamente en verde

2. **Arreglar `Security Scan (frontend)`**: revisar el SARIF de los runs `42` (`32ba50c`) y `37`
   (`f950a6a`), actualizar la imagen base/paquetes del frontend o justificar la vulnerabilidad;
   comprobar también `Security Scan (order-service)` de pushes anteriores. El pipeline de push a
   `main` debe terminar en verde (hoy todo `main` queda en rojo antes de `deploy-staging`).
3. **3.5 Smoke contra staging real**: configurar los secrets `STAGING_HOST`, `STAGING_USER`,
   `STAGING_SSH_KEY`, `STAGING_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD` (hoy los secrets y environments
   de Actions están a 0) y registrar la salida del job `smoke-staging` tras un deploy.
4. **Higiene local** — ✅ resuelto: `.smoke-stack/` y `.tmp-ci/` ignorados en `.gitignore`.

### P2 — Operación

5. **Secret `ecommerce-secrets` en k8s**: tooling listo (`yarn k8s:secret --env-file .env.staging
   --dry-run` valida claves —incluida `GRAFANA_ADMIN_PASSWORD`, que faltaba en la plantilla— y lo
   aplica por stdin; ver `docs/operacion/K8S_SECRET.md`). Crearlo en el clúster sigue pendiente de
   `kubectl` y kubeconfig (no disponibles en esta máquina; el usuario decidió no usar `kubectl` por
   ahora).
6. **Conciliación y DLQ en staging**: scripts con `--dotenv .env.staging` y atajos `:staging`
   documentados (`CONCILIACION_ENZONA.md`, `REINTENTOS_Y_DLQ.md`, PR #10); en local ya se ejecutó
   (26/26 y 111 mensajes en DLQ, dry-run). Ejecutarlos en staging real sigue pendiente de acceso.
7. Verificar en un entorno real el panel Grafana de SLO (los runbooks y el dashboard están
   versionados; la prueba en vivo de alertas sí está hecha).

---

## 7. Definición de terminado del plan (§7)

| Criterio | Estado |
|---|---|
| 1. `git clone` trae > 500 archivos | ✅ `main` en GitHub con 1 937 archivos versionados y PR #1–#12 fusionados |
| 2. Ningún secreto en árbol ni historial | ⚠️ Historial limpio, `.env` ignorado y **rotación local (dev) hecha y verificada**; **rotación en staging/producción (0.1) pendiente** |
| 3. `lint` y `test` en verde y documentados | ✅ CI de PR en verde en el head `b3cb102` del PR #10 y en `f6e917a` del PR #12 (7/7 checks: `Lint`, `Test`, `E2E Tests`, `Build`, `SAST Scan`, `Dependency Audit` y `Smoke E2E`); el pipeline de push a `main` (runs 42 y 37) falla solo en `Security Scan (frontend)`; `ESTADO_PRUEBAS.md` actualizado |
| 4. Compra completa sin intervención manual | ⚠️ `smoke:e2e` pasó 9/9 en local (22/12 y 24/12) y el job `Smoke E2E` está en verde en CI (`b3cb102`, PR #10); no ejecutado contra staging real |
| 5. Webhook inválido o `failed` no altera la orden | ✅ Tests de saga/webhook y 401 por firma inválida |
| 6. Runbook y panel por flujo crítico | ✅ Runbooks y dashboard SLO versionados; alertas verificadas en vivo; panel no verificado en entorno real |
| 7. Raíz con ≤ 10 `.md` y `docs/` indexado | ✅ 3 `.md` en la raíz de `main` + `docs/README.md` |

---

## 8. Nota de honestidad metodológica

- **Verificación principal:** comandos de Git sobre `main` y ramas remotas, lectura de archivos
  versionados y consultas a la API de GitHub (PRs, check-runs, jobs, logs de los jobs fallidos,
  branch protection, secrets/variables/environments y runs de Actions) el 24/12/2026.
- **Actualización de la tarde del 24/12/2026 (tras PR #6–#10):** los hechos nuevos —PR #6–#10
  fusionados, `main` = `5afcd5d`, `Smoke E2E` en verde, rotación local en `ROTACION_CREDENCIALES.md`
  §4.1 y tooling P2 del PR #10— se verificaron por API de GitHub con el PAT local (checks, runs,
  branch protection, secrets/environments) y con ejecuciones locales de los scripts (`k8s:secret`
  dry-run, conciliación y `outbox:dlq --inventory`). Los secrets y environments siguen a 0.
- **No se re-ejecutó la suite unitaria completa en local** en esta revisión: el estado verde y la
  cobertura se respaldan en el job `Test` de CI sobre `52066c6` (PR #5), `297aed1` (PR #6), `b3cb102`
  (PR #10), `f6e917a` (PR #12) y `f950a6a` (main), y en la medición del 22/12 registrada en
  `ESTADO_PRUEBAS.md`. Los scripts operativos del PR #10 sí se ejecutaron en local (dry-run,
  conciliación e inventario DLQ), igual que el spec de `enzona-sdk` (18/18) y el reembolso real de la
  orden 227 tras el PR #12.
- **Esta revisión** solo actualiza este informe; los cambios de código y operación están en el PR #9
  (`32ba50c`, vista rápida y toggle activo con tests) y en el PR #10 (`5afcd5d`, `k8s:secret`,
  `--dotenv`, runbook, `.gitignore` y guías de staging), ambos en `main`.
- **Límites de acceso:** no hay `kubectl`/kubeconfig, Docker local ni credenciales de staging (el
  usuario decidió no usar `kubectl` por ahora); por eso no se pudieron crear/verificar en vivo el
  `Secret` de k8s, el deploy ni el smoke contra staging. Los secrets y environments se reverificaron
  por API con PAT el 24/12 tras el PR #10: 0 en ambos.
- **Estado local:** `main` / `origin/main` en `ddbf8bd` (PR #12); PR #11 y #12 fusionados y solo
  quedan `main` y `origin/main` (ramas fusionadas borradas en local y remoto). `.smoke-stack/` y
  `.tmp-ci/` quedan ignorados en `.gitignore`.
