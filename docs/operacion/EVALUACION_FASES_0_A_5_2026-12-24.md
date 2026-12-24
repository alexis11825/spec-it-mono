# Reevaluación del plan de mejora — Fases 0 a 5 (tercera revisión)

**Fecha de la evaluación:** 24 de diciembre de 2026
**Plan de referencia:** [`PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`](./PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md) (16/12/2026)
**Evaluación anterior:** [`EVALUACION_FASES_0_A_5_2026-12-22.md`](./EVALUACION_FASES_0_A_5_2026-12-22.md) (85/100)
**Método:** contraste ítem por ítem contra el plan, con verificación directa del repositorio
(`git log`, `git ls-files`, archivos y configuración en `main`) y de GitHub por API
(PRs, checks, branch protection, secrets, variables, environments y runs de Actions).
La suite unitaria/e2e **no se volvió a ejecutar en local**: su estado se verifica con los jobs
`Test` y `E2E Tests` del CI remoto sobre los commits del 24/12/2026.

---

## 1. Resultado global

| Fase | Ítems del plan | 21/12 | 22/12 | **24/12** | Observaciones |
|---|---|---:|---:|---:|---|
| Fase 0 — Higiene y secretos | 0.1 – 0.7 | 5 / 7 | 6 / 7 | **6 / 7** | 0.7 cerrado y verificado por API; 0.1 sigue pendiente (acción del usuario) |
| Fase 1 — Seguridad y autorización | 1.1 – 1.7 | 7 / 7 | 7 / 7 | **7 / 7** | Sin cambios; el residual del suite e2e quedó reparado con el PR #2 |
| Fase 2 — Correctitud del dominio | 2.1 – 2.6 | 6 / 6 | 6 / 6 | **6 / 6** | Sin cambios |
| Fase 3 — Calidad y pruebas | 3.1 – 3.5 | 3/5 + parciales | 3.3, 3.4 ✅ · resto parcial | **4 / 5 + 3.5 parcial** | Suite y e2e en verde en CI, umbrales en el valor medido en los 11 proyectos; falta el smoke contra staging real |
| Fase 4 — Operación y observabilidad | 4.1 – 4.5 | 4 / 5 | 4 / 5 | **5 / 5** | 4.1 cerrado con prueba en vivo (22/12); permanece un fallo del pipeline push en Security Scan (Trivy) |
| Fase 5 — Documentación e higiene | 5.1 – 5.5 | 5 / 5 | 5 / 5 | **5 / 5** | Plan, evaluaciones e informe del 24/12 ya versionados en `main`; raíz con 3 `.md` |

**Total:** 33 ítems completos, 1 parcial (3.5) y 1 pendiente (0.1) de 35.

**Evidencias verificadas el 24/12/2026:**

- **`main` = `origin/main` = `6dd58ad`** (`Merge pull request #5 … docs/informe-cambios-2026-12-24`).
  PR #1 a #5 fusionados en `main`; el **PR #6** (`feat/smoke-e2e-local`, head `297aed1`, merge de
  `main` en la rama) está **abierto**, con `mergeable_state: unstable`: los 6 checks obligatorios en
  verde, pero el check no obligatorio **Smoke E2E falla** (ver sección 4).
- **Protección de rama verificada por API:** `strict: true`, `enforce_admins: true`, 0 aprobaciones
  obligatorias y 6 checks obligatorios (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`, `E2E Tests`,
  `Build`).
- **CI de PR en verde:** run `51521901063` (PR #5, commit `52066c6`) con los 12 checks de calidad y
  despliegue en `success`/`skipped` según `deploy-gate`. Run `51523315740` (PR #6, `297aed1`): los 6
  obligatorios en `success` y `Smoke E2E` en `failure`.
- **Push a `main` en rojo:** el run `51522837002` sobre `6dd58ad` termina en `failure` porque
  **`Security Scan (frontend)`** falla: Trivy detecta al menos una vulnerabilidad **CRITICAL** en la
  imagen `ghcr.io/alexis11825/spec-it-mono/frontend:0.0.0-dev.6dd58ad` (Alpine 3.24.4, 72 paquetes;
  `exit-code: 1`). Los pushes anteriores también fallaron en `Security Scan` (frontend / order-service)
  y uno en `Docker Build & Push (notification-service)`, corregido después con `node:24-alpine` en el
  PR #2 (`0c9bd75`). Los jobs de deploy y `smoke-staging` quedan `skipped` por `deploy-gate`.
- **GitHub Actions sin secretos:** `actions/secrets` → `total_count: 0`; `actions/variables` → `0`;
  `environments` → `0`. Por eso `deploy-staging`, `smoke-staging`, `docker` y `security-scan` se
  omiten en los PR y `smoke-staging` nunca se estrena.
- **Repositorio:** `git ls-files` → **1 916 archivos versionados** (bajó de 2 003 tras la limpieza de
  material antiguo del PR #2; sigue muy por encima de 500). Único `.env*` versionado: `.env.example`.
  Raíz con 3 `.md` (`README.md`, `ESTADO_PRUEBAS.md`, `INFORME_CAMBIOS_2026-12-24.md`) y `docs/`
  indexado.
- **Suite y cobertura (medición del 22/12, confirmada por el CI del 24/12):** 210 suites / 2 663 tests
  unitarios (0 fallos, 7 saltados) y **13 suites / 119 tests e2e** del gateway en verde. Los **11
  `jest.config.ts`** tienen `coverageThreshold` fijado en el valor medido (ratchet) y el job `Test` de
  CI pasa con ellos.
- **Documentación versionada en `main`:** `ESTADO_PRUEBAS.md` actualizado al 24/12, `INFORME_CAMBIOS_2026-12-24.md`,
  `docs/operacion/PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`, `EVALUACION_FASES_0_A_5_2026-12-21.md`,
  `EVALUACION_FASES_0_A_5_2026-12-22.md` (con nota posterior 5) y `CONCILIACION_ENZONA.md` (ejecución
  de referencia del 24/12).

---

## 2. Contraste ítem por ítem

### Fase 0 — Higiene de repositorio y secretos

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 0.1 Rotar credenciales | ❌ **Pendiente** | `docs/operacion/ROTACION_CREDENCIALES.md` sigue en «Estado: pendiente de ejecución (acción del usuario)». El `.env` local existe y está ignorado por Git (`!! .env`). Solo el usuario puede rotar Odoo, JWT, EnZona, SMTP y PostgreSQL. |
| 0.2 Corregir `.gitignore` | ✅ | Sin cambios; `.env.*` ignorado salvo `.env.example`. |
| 0.3 Plantilla `.env.example` | ✅ | Único `.env*` versionado. |
| 0.4 Versionar el árbol | ✅ | 1 916 archivos versionados; PR #1–#5 fusionados en `main`. |
| 0.5 Nada sensible versionado | ✅ | Historial sin secretos; `k8s/secrets.example.yaml` solo tiene `CHANGE_ME`; `git ls-files` sin `.pem`/`.key`. |
| 0.6 `.gitattributes` | ✅ | Sin cambios. |
| 0.7 Protección de rama | ✅ | Verificado por API: branch protection activa en `main`, 6 checks obligatorios, `strict: true`, `enforce_admins: true`. PR #1–#5 pasaron por PR con los 6 checks en verde. |

### Fase 1 — Seguridad y autorización

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 1.1 Escalada de rol | ✅ | `rol-inmutable.guard.ts` en `PATCH /users/:id` con tests. |
| 1.2 Estado real del pago | ✅ | `OrdenSaga.pagoCompletado` filtra `estadoPago !== 'completed'`; webhook `failed` publica `payment.failed`. |
| 1.3 Guards en microservicios | ✅ | `ServiceJwtGuard` como `APP_GUARD` vía `ServiceAuthModule` en los 5 servicios. |
| 1.4 `ValidationPipe` global | ✅ | Gateway y servicios con `whitelist` + `forbidNonWhitelisted`. |
| 1.5 Cupones y descuento en servidor | ✅ | `OptionalJwtAuthGuard`, `userId` del token, `@Roles('admin')` en cupones y total recalculado. |
| 1.6 HMAC y auditoría de webhooks | ✅ | Firma inválida → 401 con registro `signatureValid: false`. |
| 1.7 `Secret` de k8s | ✅ | `k8s/configmap.yaml` sin credenciales; plantilla `k8s/secrets.example.yaml`. Crear el `Secret` real sigue pendiente de acceso al clúster. |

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
| 2.5 Reintentos y DLQ | ✅ | `scripts/outbox-dlq.ts` + `REINTENTOS_Y_DLQ.md`; ejecutado en local (0 pendientes, 111 en DLQ, dry-run de reproceso). |
| 2.6 Conciliación EnZona ↔ orden | ✅ | `scripts/conciliacion-enzona.ts` + documento; ejecución de referencia del 24/12 en BD local: 26/26 y 15 diferencias de datos de prueba (`--strict` devuelve exit 1, documentado). |

### Fase 3 — Calidad y pruebas

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 3.1 Ejecutar suite e informar | ✅ | **210 suites / 2 663 tests / 0 fallos / 7 saltados** en la ejecución del 22/12 con cobertura y `--skip-nx-cache`; los 7 fallos de esa fecha quedaron corregidos y el job `Test` de CI pasa en `52066c6` y `297aed1`. `ESTADO_PRUEBAS.md` actualizado y versionado. La suite e2e (13 suites / 119 tests) también corre y pasa en CI. |
| 3.2 Umbrales de cobertura en CI | ✅ | 11 `jest.config.ts` con `coverageThreshold` fijado en el valor medido (ninguno bajado respecto al suelo anterior); **los 11 proyectos cumplen el objetivo** (60 % global; ≥ 80 % en payment, order e inventory) en las cuatro métricas, y el job `Test` pasa con esos suelos. |
| 3.3 Rutas de dinero | ✅ | Las 6 rutas con test de servicio y de controlador; payment-service 343 tests y order-service 302. |
| 3.4 Contratos gateway ↔ servicios | ✅ | `gateway-contracts.spec.ts` (12 tests) con DTOs y pipe reales. |
| 3.5 Smoke E2E de staging | ⚠️ **Parcial** | `yarn smoke:e2e` pasó **9/9 en local** el 22/12 (6 s) y el 24/12 (42,8 s, orden #242, stock 16 → 15). También en local: `odoo:smoke`, `odoo:smoke2`, `conciliacion:enzona` (26/26) y reproceso DLQ en dry-run. **No se ejecutó contra staging real**: no hay `STAGING_*`/`SMOKE_*` (secrets y environments a 0) y `staging.ecommerce.cu` no resuelve. El PR #6 intenta cubrir el hueco con un job `Smoke E2E` sobre stack local en el runner, pero **ese job falla** (sección 4). |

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
no están entre los 6 checks obligatorios de PR, los merges pasan aunque el pipeline posterior a
`main` falle antes de `deploy-staging`.

### Fase 5 — Documentación e higiene del monorepo

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 5.1 Mover informes | ✅ | Raíz con 3 `.md` (`README.md`, `ESTADO_PRUEBAS.md`, `INFORME_CAMBIOS_2026-12-24.md`); informes en `docs/informes/`. |
| 5.2 Separar `docs/` | ✅ | `arquitectura/`, `operacion/`, `informes/`, `decisiones/` + `docs/README.md`. |
| 5.3 ADRs | ✅ | ADR-001 a ADR-004. |
| 5.4 README ↔ docs | ✅ | Enlaces revisados. |
| 5.5 Archivos basura | ✅ | Limpieza de material antiguo en PR #2 (`75c7964`): 2 003 → 1 916 archivos versionados, sin basura en la raíz. |

**Higiene de cierre:** el plan, las dos evaluaciones anteriores, `ESTADO_PRUEBAS.md` y el informe del
24/12 **ya están versionados en `main`** (commit `52066c6`, PR #5). En el árbol de trabajo actual
(rama `feat/smoke-e2e-local`, commit local `7575a32`, por detrás de `origin/feat/smoke-e2e-local`
`297aed1`) solo queda sin seguimiento `.smoke-stack/`; conviene ignorarlo o borrarlo al terminar.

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
| 1 | **Push a `main` en rojo por Trivy** | Run `51522837002` (`6dd58ad`): `Security Scan (frontend)` failure; log de Trivy `exit-code: 1` con severidad `CRITICAL` en `ghcr.io/alexis11825/spec-it-mono/frontend:0.0.0-dev.6dd58ad` (Alpine 3.24.4, 72 paquetes). Pushes previos fallaron en `Security Scan (frontend)` u `(order-service)`. | El pipeline posterior al merge nunca llega a `deploy-staging`/`smoke-staging`; la cadena de seguridad de imágenes no está en verde. |
| 2 | **Job `Smoke E2E` del PR #6 falla** | Run `51523315740` (`297aed1`): paso «Arrancar stack local y ejecutar smoke E2E» termina con `cd: …/dist/apps/ecommerce-enterprise/backend/services/order-service: No such file or directory` y `ERROR: order-service no respondió en :3002`. | El smoke local en CI no funciona; PR #6 queda `unstable` y el hueco de staging no se cubre en CI. |
| 3 | **GitHub Actions sin secrets ni environments** | API: `actions/secrets` 0, `actions/variables` 0, `environments` 0. | `3.5` no puede ejecutarse contra staging ni `deploy-gate` deja pasar los deploys; los P2 de k8s/staging siguen bloqueados. |
| 4 | **0.1 sigue abierto** | `ROTACION_CREDENCIALES.md` «Estado: pendiente de ejecución»; `.env` local en disco. | Es el único P0 del plan; impide cerrar la Fase 0 y el ítem 2 de la definición de terminado. |
| 5 | **Sincronía local** | Rama actual `feat/smoke-e2e-local` en `7575a32`, `origin` en `297aed1`; el árbol local no tiene los `.md` del PR #5; `.smoke-stack/` sin seguimiento. | Riesgo de trabajar sobre una copia desactualizada; conviene `git pull`/merge de `main` o trabajar desde `main`. |

---

## 5. Nueva puntuación

Se mantienen los criterios y la escala (0–100) del plan y de las evaluaciones anteriores. La media de
los nueve criterios técnicos es **85,7/100** (antes 83,8).

| Criterio | 16/12 | 21/12 | 22/12 | **24/12** | Δ vs 22/12 | Motivo |
|---|---:|---:|---:|---:|---:|---|
| Alcance funcional y complejidad del dominio | 88 | 88 | 88 | **88** | 0 | Sin cambios de alcance |
| Arquitectura (patrones y fronteras de servicio) | 85 | 88 | 88 | **88** | 0 | Sin cambios |
| Calidad y consistencia del backend | 72 | 84 | 84 | **84** | 0 | Sin cambios de código productivo relevante |
| Calidad del frontend | 75 | 76 | 77 | **78** | +1 | 6 tests corregidos, cobertura 80,5/60,1/72,5/81,7 y umbral en 60,1 % de branches; sin cambios funcionales |
| Estrategia de pruebas | 68 | 83 | 88 | **91** | +3 | Suite unitaria en verde en CI (210/2 663), e2e reparada y en verde (13/119), umbrales ratchet en 11 proyectos, smokes locales E2E/Odoo/EnZona verificados; falta staging y el smoke local de CI |
| CI/CD e infraestructura | 80 | 84 | 84 | **86** | +2 | Checks en paralelo, PR #1–#5 con 6 checks en verde, e2e en CI; reste: push a `main` en rojo por Trivy y deploys/smoke-staging omitidos |
| Documentación | 74 | 89 | 88 | **90** | +2 | `ESTADO_PRUEBAS.md` y documentos de fase versionados y al día; añadido informe del 24/12 |
| **Proceso y control de versiones** | **25** | **76** | **76** | **88** | +12 | Todo el trabajo commiteado y publicado por PR con 6 checks; árbol de 1 916 archivos; queda PR #6 abierto |
| Postura de seguridad | 58 | 81 | 81 | **81** | 0 | 0.1 pendiente y `.env` local; Trivy bloquea la imagen del frontend, aunque el escáner funciona correctamente |
| **Complejidad** | **84** | **85** | **85** | **85** | 0 | Sin cambios |
| **Profesionalismo** | **71** | **83** | **83** | **86** | +3 | Evidencia verificable (API de GitHub, logs, ejecuciones locales registradas) y honestidad sobre lo pendiente; penalizan 0.1 y el pipeline push en rojo |
| **Nota combinada** | **76** | **84** | **85** | **88** | **+3** | |

### Lectura frente a los hitos del plan

| Hito esperado | Nota esperada | Realidad |
|---|---:|---|
| Fase 0 completa | 83 | **No completa**: 0.1 pendiente (único P0); el resto de la Fase 0 cerrado y verificado |
| Fases 0 + 1 | 86 | Fase 1 cerrada, Fase 0 a medias → **87–88** |
| Fases 0–3 | 89 | Fase 3 a un paso (3.5 parcial; CI de PR verde, push en rojo) y 0.1 sin cerrar → **88** |
| Fases 0–5 | 92 | No alcanzado: faltan 0.1, smoke staging real, arreglar Trivy del frontend y el job Smoke E2E de PR #6; P2 de k8s/staging |

**Nueva nota combinada: 88/100 (+3 respecto a 85).**

El salto respecto del 22/12 tiene tres causas verificables: (1) la **Fase 0 queda solo pendiente del
0.1** tras comprobar por API la protección de rama; (2) la **suite está en verde en CI** y los
**umbrales de cobertura están fijados al valor medido en los 11 proyectos**; (3) el **proceso** ya no
tiene trabajo ni documentos sin versionar (PR #2–#5 fusionados con los 6 checks obligatorios). El 90+
exige cerrar 0.1, ejecutar `smoke:e2e` contra staging real con los secrets configurados, y dejar el
pipeline push a `main` en verde (Trivy CRITICAL del frontend y job Smoke E2E del PR #6).

---

## 6. Pendientes priorizados

### P0 — Bloqueante para cerrar el plan

1. **0.1 Rotación de credenciales** (acción del usuario): rotar clave API de Odoo y credenciales de
   despliegue (JWT, EnZona, SMTP, PostgreSQL) según `docs/operacion/ROTACION_CREDENCIALES.md`.

### P1 — Dejar CI y Fase 3 completamente en verde

2. **Arreglar `Security Scan (frontend)`**: revisar el SARIF del run `51522837002`, actualizar la
   imagen base/paquetes del frontend o justificar la vulnerabilidad; comprobar también
   `Security Scan (order-service)` de pushes anteriores. El pipeline de push a `main` debe terminar
   en verde (hoy todo `main` queda en rojo antes de `deploy-staging`).
3. **PR #6 / job `Smoke E2E` local**: falta `dist/apps/ecommerce-enterprise/backend/services/order-service`
   tras el `build`; corregir el artefacto/ruta (o compilar el servicio en el job, como hace `E2E Tests`)
   y volver a ejecutar hasta verde. Es la vía para tener 3.5 verificado en CI sin depender de staging.
4. **3.5 Smoke contra staging real**: configurar los secrets `STAGING_HOST`, `STAGING_USER`,
   `STAGING_SSH_KEY`, `STAGING_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD` (hoy los secrets y environments
   de Actions están a 0) y registrar la salida del job `smoke-staging` tras un deploy.
5. **Higiene local**: sincronizar la rama de trabajo con `origin/feat/smoke-e2e-local`/`main` y
   eliminar o ignorar `.smoke-stack/`.

### P2 — Operación

6. Crear el `Secret` `ecommerce-secrets` en k8s antes de aplicar manifiestos (requiere `kubectl` y
   kubeconfig; no disponibles en esta máquina).
7. Ejecutar en staging la conciliación EnZona (`--strict` con datos reales) y el reproceso de DLQ;
   en local ya se ejecutó (26/26 y 111 mensajes en DLQ, dry-run).
8. Verificar en un entorno real el panel Grafana de SLO (los runbooks y el dashboard están
   versionados; la prueba en vivo de alertas sí está hecha).

---

## 7. Definición de terminado del plan (§7)

| Criterio | Estado |
|---|---|
| 1. `git clone` trae > 500 archivos | ✅ `main` en GitHub con 1 916 archivos versionados y PR #1–#5 fusionados |
| 2. Ningún secreto en árbol ni historial | ⚠️ Historial limpio y `.env` ignorado; **rotación (0.1) pendiente** |
| 3. `lint` y `test` en verde y documentados | ✅ CI de PR en verde (`Lint`, `Test`, `E2E Tests`, `Build`, `SAST Scan`, `Dependency Audit`) en `52066c6` y `297aed1`; `ESTADO_PRUEBAS.md` actualizado |
| 4. Compra completa sin intervención manual | ⚠️ `smoke:e2e` pasó 9/9 en local (22/12 y 24/12); no ejecutado contra staging y el job Smoke E2E del PR #6 falla |
| 5. Webhook inválido o `failed` no altera la orden | ✅ Tests de saga/webhook y 401 por firma inválida |
| 6. Runbook y panel por flujo crítico | ✅ Runbooks y dashboard SLO versionados; alertas verificadas en vivo; panel no verificado en entorno real |
| 7. Raíz con ≤ 10 `.md` y `docs/` indexado | ✅ 3 `.md` en la raíz de `main` + `docs/README.md` |

---

## 8. Nota de honestidad metodológica

- **Verificación principal:** comandos de Git sobre `main` y ramas remotas, lectura de archivos
  versionados y consultas a la API de GitHub (PRs, check-runs, jobs, logs de los jobs fallidos,
  branch protection, secrets/variables/environments y runs de Actions) el 24/12/2026.
- **No se re-ejecutó la suite unitaria en local** en esta revisión: el estado verde y la cobertura se
  respaldan en el job `Test` de CI sobre `52066c6` (PR #5) y `297aed1` (PR #6), y en la medición del
  22/12 registrada en `ESTADO_PRUEBAS.md`.
- **No se tocaron** el código de la aplicación, los workflows ni los documentos existentes; esta
  revisión solo añade este informe.
- **Límites de acceso:** no hay `kubectl`/kubeconfig, Docker local ni credenciales de staging; por eso
  no se pudieron verificar en vivo el `Secret` de k8s, el deploy ni el smoke contra staging. Los
  secrets y environments de GitHub se verificaron por API (0 en ambos).
- **Estado local:** la rama actual es `feat/smoke-e2e-local` (`7575a32`), por detrás de su remoto
  (`297aed1`, que ya incluye `main`); los conteos y archivos citados corresponden a `main` /
  `origin/main` (`6dd58ad`).
