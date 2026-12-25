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
| Fase 0 — Higiene y secretos | 0.1 – 0.7 | 5 / 7 | 6 / 7 | **6 / 7** | 0.7 cerrado y verificado por API; 0.1 **parcial**: rotación local (dev) completada el 24/12, staging/producción y portales pendientes (acción del usuario) |
| Fase 1 — Seguridad y autorización | 1.1 – 1.7 | 7 / 7 | 7 / 7 | **7 / 7** | Sin cambios; el residual del suite e2e quedó reparado con el PR #2 |
| Fase 2 — Correctitud del dominio | 2.1 – 2.6 | 6 / 6 | 6 / 6 | **6 / 6** | Sin cambios |
| Fase 3 — Calidad y pruebas | 3.1 – 3.5 | 3/5 + parciales | 3.3, 3.4 ✅ · resto parcial | **4 / 5 + 3.5 parcial** | Suite, e2e y job `Smoke E2E` local en verde en CI; falta el smoke contra staging real |
| Fase 4 — Operación y observabilidad | 4.1 – 4.5 | 4 / 5 | 4 / 5 | **5 / 5** | 4.1 cerrado con prueba en vivo (22/12); permanece un fallo del pipeline push en Security Scan (Trivy) |
| Fase 5 — Documentación e higiene | 5.1 – 5.5 | 5 / 5 | 5 / 5 | **5 / 5** | Plan, evaluaciones e informe del 24/12 ya versionados en `main`; raíz con 3 `.md` |

**Total:** 33 ítems completos y 2 parciales (0.1 y 3.5) de 35.

**Evidencias verificadas el 24/12/2026** (actualizadas el mismo día tras los PR #6, #7 y #8):

- **`main` = `origin/main` = `f950a6a`** (`docs(runbook): registra rotacion de credenciales local (dev) (PR #8)`).
  PR #1 a #8 fusionados en `main` y ningún PR abierto. Esta evaluación se redactó en `4a2d42f`
  (24/12, mañana); los PR #6 (`7579932`, job `Smoke E2E` en CI), #7 (`4326c70`, merge de esta
  evaluación) y #8 (`f950a6a`, runbook con la rotación local) se fusionaron después y se incorporan
  a esta actualización.
- **Protección de rama verificada por API:** `strict: true`, `enforce_admins: true`, 0 aprobaciones
  obligatorias y 6 checks obligatorios (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`, `E2E Tests`,
  `Build`).
- **CI de PR en verde:** run `51521901063` (PR #5, commit `52066c6`) con los 12 checks de calidad y
  despliegue en `success`/`skipped` según `deploy-gate`. El job `Smoke E2E` del PR #6 quedó en verde
  con el arreglo del `clean` del gateway (`d593dfe`) y el PR se fusionó (`7579932`); en el run de push
  `51610299165` sobre `f950a6a` el job `Smoke E2E` y los 6 obligatorios figuran en `success`.
- **Push a `main` en rojo:** el run `51610299165` sobre `f950a6a` termina en `failure` porque
  **`Security Scan (frontend)`** falla: Trivy detecta al menos una vulnerabilidad **CRITICAL** en la
  imagen `ghcr.io/alexis11825/spec-it-mono/frontend` (Alpine 3.24.4; `exit-code: 1`); los demás
  `Security Scan` quedan `cancelled` al fallar el del frontend. Los pushes anteriores también fallaron
  en `Security Scan` (frontend / order-service) y uno en `Docker Build & Push (notification-service)`,
  corregido después con `node:24-alpine` en el PR #2 (`0c9bd75`). Los jobs de deploy y `smoke-staging`
  quedan `skipped` por `deploy-gate`.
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
  `EVALUACION_FASES_0_A_5_2026-12-22.md` (con nota posterior 5), `CONCILIACION_ENZONA.md` (ejecución
  de referencia del 24/12) y `ROTACION_CREDENCIALES.md` actualizado con la rotación local (§4.1 y
  filas 14–15 de la checklist marcadas ✅).

---

## 2. Contraste ítem por ítem

### Fase 0 — Higiene de repositorio y secretos

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 0.1 Rotar credenciales | ⚠️ **Parcial** | **Local (dev) completada y verificada el 24/12** (§4.1 del runbook, filas 14–15 ✅): `JWT_SECRET`/`JWT_REFRESH_SECRET`, `DB_PASSWORD`, `REDIS_PASSWORD` y `SEED_USER_PASSWORD`, versionada en el PR #8 → `main` `f950a6a`. **Siguen pendientes staging, producción y los portales** (filas 1–13 ☐: Odoo API key, JWT/DB/Redis/SMTP/EnZona/Transfermovil en cada entorno, `OPENROUTER_API_KEY` y secrets de CI/CD), acción del usuario en los servidores y portales. |
| 0.2 Corregir `.gitignore` | ✅ | Sin cambios; `.env.*` ignorado salvo `.env.example`. |
| 0.3 Plantilla `.env.example` | ✅ | Único `.env*` versionado. |
| 0.4 Versionar el árbol | ✅ | 1 916 archivos versionados; PR #1–#5 fusionados en `main`. |
| 0.5 Nada sensible versionado | ✅ | Historial sin secretos; `k8s/secrets.example.yaml` solo tiene `CHANGE_ME`; `git ls-files` sin `.pem`/`.key`. |
| 0.6 `.gitattributes` | ✅ | Sin cambios. |
| 0.7 Protección de rama | ✅ | Verificado por API: branch protection activa en `main`, 6 checks obligatorios, `strict: true`, `enforce_admins: true`. PR #1–#8 pasaron por PR con los 6 checks en verde. |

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
| 3.5 Smoke E2E de staging | ⚠️ **Parcial** | `yarn smoke:e2e` pasó **9/9 en local** el 22/12 (6 s) y el 24/12 (42,8 s, orden #242, stock 16 → 15). También en local: `odoo:smoke`, `odoo:smoke2`, `conciliacion:enzona` (26/26) y reproceso DLQ en dry-run. **En CI:** el PR #6 quedó fusionado (`7579932`) y el job `Smoke E2E` pasa en verde en los runs `51526851460` y `51610299165`, cubriendo el smoke local en el runner. **No se ejecutó contra staging real**: no hay `STAGING_*`/`SMOKE_*` (secrets y environments a 0) y `staging.ecommerce.cu` no resuelve. |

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
24/12 **ya están versionados en `main`** (commit `52066c6`, PR #5). `.smoke-stack/` y `.tmp-ci/` se
añadieron a `.gitignore`, así que el árbol de trabajo queda limpio (`git status` sin archivos sin
seguimiento).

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
| 1 | **Push a `main` en rojo por Trivy** (abierto) | Run `51610299165` (`f950a6a`): `Security Scan (frontend)` failure; Trivy `exit-code: 1` con severidad `CRITICAL` en la imagen del frontend (Alpine 3.24.4); los demás `Security Scan` quedan `cancelled`. Pushes previos fallaron en `Security Scan (frontend)` u `(order-service)`. | El pipeline posterior al merge no llega a `deploy-staging`/`smoke-staging`; la cadena de seguridad de imágenes no está en verde. |
| 2 | **Job `Smoke E2E` del PR #6** — ✅ resuelto | Fallaba en `297aed1` por el `clean` del gateway; corregido en `d593dfe`, PR #6 fusionado (`7579932`). `Smoke E2E` en `success` en los runs `51526851460` (`7579932`) y `51610299165` (`f950a6a`). | El smoke local en CI queda cubierto sin depender de staging. |
| 3 | **GitHub Actions sin secrets ni environments** (abierto) | API: `actions/secrets` 0, `actions/variables` 0, `environments` 0. | `3.5` no puede ejecutarse contra staging ni `deploy-gate` deja pasar los deploys; los P2 de k8s/staging siguen bloqueados. |
| 4 | **0.1 parcialmente resuelto** | `ROTACION_CREDENCIALES.md` §4.1 y filas 14–15 ✅ (rotación local dev: JWT, DB, Redis, usuario semilla), versionado en el PR #8 (`f950a6a`). Filas 1–13 ☐ (staging/producción y portales). | Ya no es un P0 «sin empezar», pero sigue impidiendo cerrar la Fase 0 y el ítem 2 de la definición de terminado. |
| 5 | **Sincronía local** — ✅ resuelto | `main` local en `32ba50c` (PR #9); el commit pendiente de `docs/evaluacion-2026-12-24` se incorporó por PR y `.smoke-stack/` y `.tmp-ci/` quedaron ignorados en `.gitignore`. | Sin riesgo de trabajar sobre copia desactualizada ni directorios sin seguimiento. |

---

## 5. Nueva puntuación

Se mantienen los criterios y la escala (0–100) del plan y de las evaluaciones anteriores. La media de
los nueve criterios técnicos es **86,8/100** (antes 85,7; la columna «24/12» incorpora la actualización
de la tarde: rotación local, PR #6–#8 fusionados y `Smoke E2E` en verde).

| Criterio | 16/12 | 21/12 | 22/12 | **24/12** | Δ vs 22/12 | Motivo |
|---|---:|---:|---:|---:|---:|---|
| Alcance funcional y complejidad del dominio | 88 | 88 | 88 | **88** | 0 | Sin cambios de alcance |
| Arquitectura (patrones y fronteras de servicio) | 85 | 88 | 88 | **88** | 0 | Sin cambios |
| Calidad y consistencia del backend | 72 | 84 | 84 | **84** | 0 | Sin cambios de código productivo relevante |
| Calidad del frontend | 75 | 76 | 77 | **78** | +1 | 6 tests corregidos, cobertura 80,5/60,1/72,5/81,7 y umbral en 60,1 % de branches; sin cambios funcionales |
| Estrategia de pruebas | 68 | 83 | 88 | **92** | +4 | Suite unitaria en verde en CI (210/2 663), e2e reparada y en verde (13/119), umbrales ratchet en 11 proyectos, smokes locales E2E/Odoo/EnZona verificados y job `Smoke E2E` en verde en CI (`51610299165`); falta el smoke contra staging real |
| CI/CD e infraestructura | 80 | 84 | 84 | **88** | +4 | Checks en paralelo, PR #1–#8 con 6 checks en verde, e2e y `Smoke E2E` local en CI; reste: push a `main` en rojo por Trivy y deploys/smoke-staging omitidos |
| Documentación | 74 | 89 | 88 | **91** | +3 | `ESTADO_PRUEBAS.md` y documentos de fase versionados y al día; añadidos el informe del 24/12 y el runbook `ROTACION_CREDENCIALES.md` con la rotación local (§4.1) |
| **Proceso y control de versiones** | **25** | **76** | **76** | **90** | +14 | Todo el trabajo commiteado y publicado por PR con 6 checks; PR #6–#8 fusionados, ningún PR abierto; árbol de 1 916 archivos |
| Postura de seguridad | 58 | 81 | 81 | **82** | +1 | Rotación local (dev) de JWT/DB/Redis/usuario semilla hecha y verificada; siguen pendientes Odoo API key y staging/producción, y Trivy bloquea la imagen del frontend |
| **Complejidad** | **84** | **85** | **85** | **85** | 0 | Sin cambios |
| **Profesionalismo** | **71** | **83** | **83** | **88** | +5 | Evidencia verificable (API de GitHub, logs, ejecuciones locales registradas, rotación local documentada sin exponer valores) y honestidad sobre lo pendiente; penalizan 0.1 en entornos desplegados y el pipeline push en rojo |
| **Nota combinada** | **76** | **84** | **85** | **89** | **+4** | |

### Lectura frente a los hitos del plan

| Hito esperado | Nota esperada | Realidad |
|---|---:|---|
| Fase 0 completa | 83 | **No completa**: 0.1 parcial (rotación local dev ✅; staging/producción y portales pendientes); el resto de la Fase 0 cerrado y verificado |
| Fases 0 + 1 | 86 | Fase 1 cerrada, Fase 0 con 0.1 parcial → **88–89** |
| Fases 0–3 | 89 | Fase 3 con 3.5 parcial (smoke local ya en verde en CI; falta staging) y 0.1 parcial → **89** |
| Fases 0–5 | 92 | No alcanzado: faltan 0.1 en staging/producción y portales, smoke staging real, arreglar Trivy del frontend y P2 de k8s/staging |

**Nueva nota combinada: 89/100 (+1 respecto a la versión de la mañana con 88; +4 respecto a 85 del 22/12).**

Respecto del 22/12, el salto tiene causas verificables: (1) la **Fase 0 queda solo pendiente del
0.1** (y su parte local ya está hecha) tras comprobar por API la protección de rama; (2) la **suite
está en verde en CI** y los **umbrales de cobertura están fijados al valor medido en los 11
proyectos**; (3) el **proceso** ya no tiene trabajo, PRs ni documentos sin versionar (PR #2–#8
fusionados con los 6 checks obligatorios, job `Smoke E2E` en verde). El 90+ exige cerrar 0.1 en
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

2. **Arreglar `Security Scan (frontend)`**: revisar el SARIF del run `51610299165`, actualizar la
   imagen base/paquetes del frontend o justificar la vulnerabilidad; comprobar también
   `Security Scan (order-service)` de pushes anteriores. El pipeline de push a `main` debe terminar
   en verde (hoy todo `main` queda en rojo antes de `deploy-staging`).
3. **3.5 Smoke contra staging real**: configurar los secrets `STAGING_HOST`, `STAGING_USER`,
   `STAGING_SSH_KEY`, `STAGING_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD` (hoy los secrets y environments
   de Actions están a 0) y registrar la salida del job `smoke-staging` tras un deploy.
4. **Higiene local** — ✅ resuelto: `.smoke-stack/` y `.tmp-ci/` ignorados en `.gitignore`.

### P2 — Operación

5. **Secret `ecommerce-secrets` en k8s**: tooling listo (`yarn k8s:secret --env-file .env.staging
   --dry-run` valida claves —incluida `GRAFANA_ADMIN_PASSWORD`, que faltaba en la plantilla— y lo
   aplica por stdin; ver `docs/operacion/K8S_SECRET.md`). Crearlo en el clúster sigue pendiente de
   `kubectl` y kubeconfig (no disponibles en esta máquina).
6. **Conciliación y DLQ en staging**: scripts con `--dotenv .env.staging` y atajos `:staging`
   documentados (`CONCILIACION_ENZONA.md`, `REINTENTOS_Y_DLQ.md`); en local ya se ejecutó (26/26 y
   111 mensajes en DLQ, dry-run). Ejecutarlos en staging real sigue pendiente de acceso.
7. Verificar en un entorno real el panel Grafana de SLO (los runbooks y el dashboard están
   versionados; la prueba en vivo de alertas sí está hecha).

---

## 7. Definición de terminado del plan (§7)

| Criterio | Estado |
|---|---|
| 1. `git clone` trae > 500 archivos | ✅ `main` en GitHub con 1 916 archivos versionados y PR #1–#8 fusionados |
| 2. Ningún secreto en árbol ni historial | ⚠️ Historial limpio, `.env` ignorado y **rotación local (dev) hecha y verificada**; **rotación en staging/producción (0.1) pendiente** |
| 3. `lint` y `test` en verde y documentados | ✅ En `main` `f950a6a` (run `51610299165`): `Lint`, `Test`, `E2E Tests`, `Build`, `SAST Scan`, `Dependency Audit` y `Smoke E2E` en `success`; `ESTADO_PRUEBAS.md` actualizado |
| 4. Compra completa sin intervención manual | ⚠️ `smoke:e2e` pasó 9/9 en local (22/12 y 24/12) y el job `Smoke E2E` está en verde en CI (`51610299165`); no ejecutado contra staging real |
| 5. Webhook inválido o `failed` no altera la orden | ✅ Tests de saga/webhook y 401 por firma inválida |
| 6. Runbook y panel por flujo crítico | ✅ Runbooks y dashboard SLO versionados; alertas verificadas en vivo; panel no verificado en entorno real |
| 7. Raíz con ≤ 10 `.md` y `docs/` indexado | ✅ 3 `.md` en la raíz de `main` + `docs/README.md` |

---

## 8. Nota de honestidad metodológica

- **Verificación principal:** comandos de Git sobre `main` y ramas remotas, lectura de archivos
  versionados y consultas a la API de GitHub (PRs, check-runs, jobs, logs de los jobs fallidos,
  branch protection, secrets/variables/environments y runs de Actions) el 24/12/2026.
- **Actualización de la tarde del 24/12/2026:** los hechos nuevos (PR #6–#8 fusionados, `main` =
  `f950a6a`, job `Smoke E2E` en verde y rotación local documentada en `ROTACION_CREDENCIALES.md` §4.1)
  se verificaron por API pública de GitHub sobre el run `51610299165` (el PAT guardado en local
  devolvió `401 Bad credentials` en ese momento, por lo que la consulta fue sin autenticar) y leyendo
  el runbook versionado.
- **No se re-ejecutó la suite unitaria en local** en esta revisión: el estado verde y la cobertura se
  respaldan en el job `Test` de CI sobre `52066c6` (PR #5), `297aed1` (PR #6) y `f950a6a` (main), y
  en la medición del 22/12 registrada en `ESTADO_PRUEBAS.md`.
- **No se tocaron** el código de la aplicación, los workflows ni los documentos existentes; esta
  revisión solo actualiza este informe.
- **Límites de acceso:** no hay `kubectl`/kubeconfig, Docker local ni credenciales de staging; por eso
  no se pudieron verificar en vivo el `Secret` de k8s, el deploy ni el smoke contra staging. Los
  secrets y environments de GitHub se verificaron por API en la verificación de la mañana (0 en ambos)
  y no consta que hayan cambiado.
- **Estado local:** `main` / `origin/main` en `32ba50c` (PR #9); las ramas de trabajo se sincronizan
  con `main` y `.smoke-stack/` y `.tmp-ci/` quedan ignorados en `.gitignore`.
