# Reevaluación del plan de mejora — Fases 0 a 5

**Fecha de la evaluación:** 21 de diciembre de 2026
> **Nota posterior (22/12/2026):** el repositorio ya tiene `origin`
> (`https://github.com/alexis11825/spec-it-mono.git`), `origin/main` = `main` = `01db3d1` y la rama
> `004-web-user-dashboard` publicada con los commits de cierre (`f324339` alertas 4.1, `c369108`
> CI/SAST, entre otros). El ítem **0.7 queda parcial**: remoto y push hechos; falta configurar
> branch protection en `main`/exigir CI para el merge y comprobar la ejecución real del workflow en
> GitHub. Este informe se conserva como corte histórico del 21/12; el estado actualizado está en
> [`EVALUACION_FASES_0_A_5_2026-12-22.md`](./EVALUACION_FASES_0_A_5_2026-12-22.md).
> **Nota posterior 2 (23/12/2026):** el ítem **0.7 ya está cerrado**: branch protection activa en
> `main` con 6 checks de CI obligatorios y pipeline en verde en el PR #1. Queda abierto como P0
> solo 0.1 (rotación de credenciales, acción del usuario). Ver nota posterior 4 del informe del 22/12.
**Plan de referencia:** [`PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`](./PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md) (16/12/2026)
**Fuente de cierre:** [`Las 5 Fases concluidas.txt`](./Las%205%20Fases%20concluidas.txt)
**Método:** contraste ítem por ítem contra el plan, con verificación directa en el repositorio
(`git ls-files`, `git log`, configuración, código, scripts y documentos). No se re-ejecutó la
suite completa durante esta revisión: los resultados de pruebas se toman de
[`ESTADO_PRUEBAS.md`](../../ESTADO_PRUEBAS.md) y se indica expresamente lo que no está
verificado en vivo.

---

## 1. Resultado global

| Fase | Ítems del plan | Estado | Observaciones |
|---|---|---:|---|
| Fase 0 — Higiene y secretos | 0.1 – 0.7 | **5 / 7** | 0.2 a 0.6 cerrados; **0.1 (rotación) pendiente y 0.7 parcial** (remoto + push ✅ el 22/12/2026; protección de rama pendiente) |
| Fase 1 — Seguridad y autorización | 1.1 – 1.7 | **7 / 7** | Cerrados y con evidencia en código/tests; queda el requisito operativo de crear el `Secret` de k8s antes de desplegar |
| Fase 2 — Correctitud del dominio | 2.1 – 2.6 | **6 / 6** | Cerrados; scripts operativos creados (su ejecución en staging/producción no consta) |
| Fase 3 — Calidad y pruebas | 3.1 – 3.5 | **3.1, 3.3, 3.4 ✅ · 3.2, 3.5 parciales** | Suite verde registrada; umbrales activos pero objetivos 60/80 no cumplidos en varias métricas; smoke e2e creado pero no ejecutado contra staging |
| Fase 4 — Operación y observabilidad | 4.1 – 4.5 | **4 / 5** | 4.2 a 4.5 cerrados; 4.1 cableado y con tests, prueba de alerta en vivo pendiente |
| Fase 5 — Documentación e higiene | 5.1 – 5.5 | **5 / 5** | docs reorganizado, índice, 4 ADRs, enlaces revisados; basura citada ya no existe |

**Evidencias verificadas el 21/12/2026:**

- `git ls-files` → **2 003 archivos versionados** (antes: 10).
- **12 commits temáticos** de la Fase 0 (desde `b0c0d61` hasta `HEAD`, inclusive); total del repo: 15 commits.
- Único archivo `.env*` versionado: `.env.example`. `.env.production` y `.env.staging` responden a la regla `.env.*` de `.gitignore`.
- `docs/` → **925 archivos versionados**, con `docs/README.md` como índice.
- Raíz del monorepo → **2 archivos `.md`** (`README.md` y `ESTADO_PRUEBAS.md`), dentro del límite ≤ 10.
- **11 `jest.config.ts`** con `coverageThreshold` (product, payment, inventory, order, notification, backend/gateway, frontend, shared-models, env-validator, observability, service-auth).
- Existen y están versionados: `scripts/smoke-e2e.ts`, `scripts/restore-postgres.mjs/.sh`, `scripts/validate-env.mjs`, `scripts/conciliacion-enzona.ts`, `scripts/outbox-dlq.ts`, `scripts/fire-test-alert.mjs`.
- Existen y están versionados: `k8s/secrets.example.yaml`, `docs/decisiones/ADR-001..004`, `docs/operacion/RUNBOOK_*.md`, `OBSERVABILIDAD.md`, `SLO.md`, `BACKUP_RESTORE.md`.
- Código verificado: `ServiceAuthModule` importado en los 5 microservicios; `RolInmutableGuard` en `users.controller.ts`; `ValidationPipe` con `forbidNonWhitelisted` en gateway y microservicios; `OptionalJwtAuthGuard` en `coupon-proxy.controller.ts`; `@Roles('admin')` en `coupon.controller.ts`; `UnauthorizedException` + `signatureValid: false` en `payment.service.ts`; `lock: { mode: 'pessimistic_write' }` y `stock_pendiente_odoo` en `inventory-sync.service.ts`; `alerts.controller.ts` y `gateway-contracts.spec.ts` presentes; `k8s/configmap.yaml` sin bloque `Secret` con credenciales.

---

## 2. Contraste ítem por ítem

### Fase 0 — Higiene de repositorio y secretos

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 0.1 Rotar credenciales | ❌ **Pendiente** | Acción del usuario: clave API de Odoo y credenciales de despliegue (JWT, ENZONA, SMTP, DB). El `.env` local sigue en disco (ignorado por Git). |
| 0.2 Corregir `.gitignore` | ✅ | `.env.*` con `!.env.example`; `git check-ignore -v .env.production` devuelve `.gitignore:9:.env.*`. Añadidos `.qwen/`, `settings.local.json`, `set/`, `setin/`, `logs/`, `backups/`, `output.json`, `__pycache__/`. |
| 0.3 Plantilla `.env.example` | ✅ | Existe y es el único `.env*` versionado. |
| 0.4 Versionar el árbol | ✅ | 2 003 archivos en 12 commits temáticos. |
| 0.5 Nada sensible versionado | ✅ | Búsqueda en `git ls-files` de `.env`, `.pem`, `.key`, `salva`, `settings.local`: solo `.env.example` (los otros dos aciertos son HTML de typedoc con la palabra `env-validator`). |
| 0.6 `.gitattributes` | ✅ | Presente con normalización EOL y binarios marcados. |
| 0.7 Protección de rama | ⚠️ **Parcial** | Remoto GitHub configurado (`origin` = `alexis11825/spec-it-mono`), `origin/main` = `01db3d1` y rama `004-web-user-dashboard` publicada (incluye `f324339`, `c369108`). **Pendiente**: branch protection en `main`, CI obligatorio para el merge y verificar el workflow en GitHub. |

### Fase 1 — Seguridad y autorización

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 1.1 Escalada de rol | ✅ | `rol-inmutable.guard.ts` (403 si el body trae `rol`, deliberadamente guard para no devolver 400), aplicado en `PATCH /users/:id`, con 6 tests unitarios y e2e. |
| 1.2 Estado real del pago | ✅ | `OrdenSaga.pagoCompletado` filtra `estadoPago !== 'completed'`; webhook `failed` publica `payment.failed`; tests existentes. |
| 1.3 Guards en microservicios | ✅ | `ServiceJwtGuard` con `jwt.verify` como `APP_GUARD` vía `ServiceAuthModule`, importado en los 5 servicios; 11 tests propios añadidos. |
| 1.4 `ValidationPipe` global | ✅ | Gateway y servicios con `whitelist: true` + `forbidNonWhitelisted: true`. |
| 1.5 Cupones y descuento en servidor | ✅ | `OptionalJwtAuthGuard` para carrito invitado; `userId` sale del token y no de la query; `@Roles('admin')` en el controlador de cupones de order-service; total recalculado y clampeado a ≥ 0. |
| 1.6 HMAC y auditoría de webhooks | ✅ | Firma inválida responde **401** (antes 500) en EnZona y Transfermovil, con registro `signatureValid: false`. |
| 1.7 `Secret` de k8s | ✅ | `k8s/configmap.yaml` sin credenciales en texto plano; plantilla `k8s/secrets.example.yaml` con `CHANGE_ME`. Requiere crear el Secret antes de aplicar manifiestos. |

**Residual de Fase 1:** la propia nota de cierre advierte que el suite e2e del repo no es
ejecutable con `nx e2e` (`testMatch` no cubre `*.e2e-spec.ts`, `globalSetup` espera el gateway
en `:3000` y 11 de 12 specs tienen mal la ruta a `AppModule`). No forma parte del plan, pero
sigue siendo deuda técnica.

### Fase 2 — Correctitud del dominio

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 2.1 Sobreventa | ✅ | Deducción con `lock: pessimistic_write` (`FOR UPDATE`) + lock Redis en `inventory-sync.service.ts`. |
| 2.2 Cron no pisa reservas | ✅ | `stock_pendiente_odoo` se suma al deducir/reponer y se resta en la sincronización (`GREATEST(odooQty - stock_pendiente_odoo, 0)`); test que lo comprueba. |
| 2.3 Outbox transaccional | ✅ | `QueryRunner` + `startTransaction` en `order.service.ts` y resto de servicios. |
| 2.4 Idempotencia E2E | ✅ | Tests de idempotencia en pago y webhook (doble webhook → un solo `payment.completed`). |
| 2.5 Reintentos y DLQ | ✅ | `scripts/outbox-dlq.ts` + documentación `REINTENTOS_Y_DLQ.md`. |
| 2.6 Conciliación EnZona ↔ orden | ✅ | `scripts/conciliacion-enzona.ts` + `CONCILIACION_ENZONA.md`. |

### Fase 3 — Calidad y pruebas

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 3.1 Ejecutar suite e informar | ✅ | `ESTADO_PRUEBAS.md`: 200 suites / **2 140 tests**, 0 fallos, 7 saltados, 2 m 42 s. Corregido el gateway que duplicaba 61 specs de microservicios. |
| 3.2 Umbrales de cobertura en CI | ⚠️ **Parcial** | Mecanismo activo en 11 proyectos y el job de CI falla si baja. Pero **no se alcanza el objetivo 60 % global / 80 % en servicios de dinero**: payment 75,2/61,7/57,1/78,2; order branches 64,7 y funcs 72,6; inventory 44,5/20,5/40,4/45,9; gateway branches 57,2 (<60); frontend branches 43,2 (<60); service-auth funcs 50 (<60). Se aplicó ratchet y las brechas están documentadas. |
| 3.3 Rutas de dinero | ✅ | Las 6 rutas (crear orden, cupón, crear pago, webhook OK, webhook KO, reembolso) con test de servicio y de controlador. |
| 3.4 Contratos gateway ↔ servicios | ✅ | `gateway-contracts.spec.ts` (12 tests, en verde) con los DTOs y el pipe reales. |
| 3.5 Smoke E2E de staging | ⚠️ **Parcial** | `scripts/smoke-e2e.ts` + `yarn smoke:e2e` + job `smoke-staging` en `.github/workflows/ci.yml`; **no ejecutado contra staging** (requiere servicios arriba y secretos `SMOKE_EMAIL`/`SMOKE_PASSWORD`). |

### Fase 4 — Operación y observabilidad

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 4.1 Alertas desplegadas | ⚠️ **Configurativo** | `prometheus.yml` → Alertmanager, reglas SLO reescritas, rutas por severidad, `alerts.controller.ts` con 7 tests + supertest; compose y `k8s/observability.yaml`. La prueba de disparo real de una alerta queda pendiente de stack levantado. |
| 4.2 SLO y panel | ✅ | Gauges `outbox_pending_messages` y `outbox_dead_lettered_messages` refrescados por order-service; dashboard Grafana con fila por servicio; `SLO.md`. |
| 4.3 Runbooks | ✅ | `RUNBOOKS.md` + 4 runbooks (orden atascada, pago sin confirmar, DLQ, stock descuadrado); SQL validado contra base real. |
| 4.4 Backup y restauración | ✅ | Ejecutado el 19/12/2026: 33 tablas, 0 errores, conteos origen = destino; registrado en `BACKUP_RESTORE.md` §5; scripts multiplataforma. |
| 4.5 Configuración por entorno | ✅ | `FRONTEND_URL`/`CORS_ORIGINS` corregidos en `.env.production`, staging, k8s y compose; `:?` fail-fast; `EnvValidatorService` trata staging como producción y rechaza `localhost`, `*` y SSL inseguro; scripts `env:check:staging|prod`. |

### Fase 5 — Documentación e higiene del monorepo

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 5.1 Mover informes | ✅ | Informes en `docs/informes/` con prefijo de fecha; raíz con 2 `.md` (≤ 10). |
| 5.2 Separar `docs/` | ✅ | `arquitectura/`, `operacion/`, `informes/`, `decisiones/` + índice `docs/README.md`. |
| 5.3 ADRs | ✅ | ADR-001 outbox transaccional, ADR-002 Redis Streams + DLQ, ADR-003 QR estático, ADR-004 conciliación. |
| 5.4 README ↔ docs | ✅ | `README.md` raíz enlaza `docs/README.md`; referencias cruzadas corregidas; 134 enlaces relativos revisados. |
| 5.5 Archivos basura | ✅ | Eliminados `-p/` y `null`; `$null`, `$null)`, `💡`, `libs/libs.rar` no existían. La carpeta `Salva de env` citada como pendiente **no está presente** en el árbol actual. |

**Pendiente menor de higiene:** en `docs/operacion/` hay archivos de cierre sin versionar
(`PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`, `Las 5 Fases concluidas.txt` modificado,
`ErroresPendientesFase0.txt`, `Las5Fasesconcluidas.txt`). Conviene commitearlos o moverlos a
`docs/informes/` con prefijo de fecha y eliminar el duplicado sin espacios.

---

## 3. Nueva puntuación

Se mantienen los mismos criterios del plan original y la misma escala (0–100). La nota
combinada conserva el carácter holístico del plan original; como referencia, la media de los
nueve criterios técnicos es **83,2/100**.

| Criterio | 16/12/2026 | 21/12/2026 | Δ | Motivo |
|---|---:|---:|---:|---|
| Alcance funcional y complejidad del dominio | 88 | **88** | 0 | Sin cambios de alcance; sigue siendo un dominio amplio y no trivial |
| Arquitectura (patrones y fronteras de servicio) | 85 | **88** | +3 | Outbox transaccional, idempotencia E2E, DLQ con reproceso, guard de servicio real y conciliación cerrados |
| Calidad y consistencia del backend | 72 | **84** | +12 | 403 de rol, cupones autorizados y recalculados, webhook 401, guards en los 5 servicios, contratos |
| Calidad del frontend | 75 | **76** | +1 | Sin trabajo funcional; solo umbral de cobertura (branches 43,2 % sigue bajo 60) |
| Estrategia de pruebas | 68 | **83** | +15 | 2 140 tests verdes documentados, umbrales en 11 proyectos, 6 rutas de dinero, contratos, smoke script; brechas de cobertura y smoke no ejecutado |
| CI/CD e infraestructura | 80 | **84** | +4 | Job de cobertura, `smoke-staging`, manifiestos de observabilidad, Secret fuera de configmap; CI sin ejecutar en remoto |
| Documentación | 74 | **89** | +15 | `docs/` estructurado e indexado, 4 ADRs, runbooks, SLO, backup, informes fechados, enlaces revisados |
| **Proceso y control de versiones** | **25** | **76** | +51 | 2 003 archivos versionados en 12 commits temáticos, `.gitattributes`, `.gitignore`; al corte faltaban remoto y branch protection (remoto y push resueltos el 22/12; falta la protección) |
| Postura de seguridad | 58 | **81** | +23 | Autorización y webhooks corregidos, Secret fuera de k8s, `.env` ignorado; **rotación pendiente (0.1)** y `.env` local en texto plano |
| **Complejidad** | **84** | **85** | +1 | Patrones añadidos (guards, contratos, SLO, conciliación) |
| **Profesionalismo** | **71** | **83** | +12 | Higiene de repo, ADRs, runbooks, evidencia de pruebas; restan PR/branch protection (remoto ya publicado) y verificaciones en vivo |
| **Nota combinada** | **76** | **84** | **+8** | |

### Lectura frente a los hitos del plan

| Hito esperado | Nota esperada | Realidad |
|---|---:|---|
| Fase 0 completa | 83 | **No completa al 100 %**: 0.1 pendiente y 0.7 parcial (remoto + push ✅ el 22/12; falta branch protection) → proceso 76 y seguridad 81 |
| Fases 0 + 1 | 86 | Fase 1 cerrada; Fase 0 a medias |
| Fases 0–3 | 89 | Fases 2 y 3 casi cerradas (3.2 y 3.5 parciales) → **84** |
| Fases 0–5 | 92 | No alcanzado: faltan 0.1, la protección de rama de 0.7 (remoto ya publicado), objetivos de cobertura y verificaciones en vivo |

**Nueva nota combinada: 84/100 (+8 respecto a 76).**

El salto es sustancial en versionado (+51), pruebas (+15), documentación (+15) y seguridad
(+23). El techo de 88–90 se alcanza cerrando los pendientes P0/P1 de la sección siguiente; el
92 exige cumplir todos los criterios de aceptación sin excepciones.

---

## 4. Pendientes priorizados

### P0 — Bloqueantes para cerrar el plan

1. **0.1 Rotación de credenciales**: rotar la clave API de Odoo (usuario `alexis11824@gmail.com`)
   y las credenciales de despliegue (JWT, ENZONA, SMTP, PostgreSQL) donde vivan sus valores
   reales. El informe de Fase 1 señala además las claves de EnZona en `.env.production` y
   `.env.staging`; aunque esos archivos no están en el árbol actual, si existen en otros
   entornos deben rotarse.
2. **0.7 Protección de rama (remoto y push ✅ el 22/12/2026)**: el repositorio está en GitHub con
   `origin/main` = `01db3d1` y la rama `004-web-user-dashboard` publicada. **Pendiente**:
   configurar branch protection en `main`, exigir CI para el merge y comprobar la ejecución real
   del pipeline `.github/workflows/ci.yml`.

### P1 — Cierre real de la Fase 3 y verificación de la Fase 4

3. **Cobertura a objetivo**: subir payment (branches/funcs), order (branches/funcs), inventory
   (44/20/40/45) hacia el 80 %; gateway branches, frontend branches y service-auth funcs hacia
   el 60 %. El ratchet ya impide retroceder.
4. **3.5 Smoke E2E**: ejecutar `yarn smoke:e2e` contra staging con `SMOKE_EMAIL`/`SMOKE_PASSWORD`
   y registrar la salida del job `smoke-staging`.
5. **4.1 Prueba en vivo de alertas**: con el stack levantado, detener y arrancar
   `notification-service`, verificar `POST /api/v1/alerts`, el log `FIRING/RESOLVED` y el email
   si `ALERT_EMAIL_TO` está definido.
6. **Reparar el suite e2e del repo**: `testMatch` de `*.e2e-spec.ts`, `globalSetup` y las 11
   rutas erróneas a `AppModule` para que `nx e2e` sea ejecutable.
7. **Higiene de cierre**: commitear o mover los archivos de fase sin versionar en
   `docs/operacion/` y eliminar `Las5Fasesconcluidas.txt` (duplicado).

### P2 — Operación

8. Crear el `Secret` `ecommerce-secrets` en k8s antes de aplicar manifiestos
   (`kubectl create secret generic` o Sealed Secrets).
9. Ejecutar y registrar en staging los scripts operativos de conciliación y reproceso de DLQ
   (hasta ahora hay evidencia de código y tests, no de ejecución productiva).

---

## 5. Definición de terminado del plan (§7)

| Criterio | Estado |
|---|---|
| 1. `git clone` trae > 500 archivos | ✅ Remoto GitHub con `main` (`01db3d1`) y rama `004-web-user-dashboard` publicados; 2 003 archivos versionados |
| 2. Ningún secreto en árbol ni historial | ⚠️ Historial limpio y `.env` ignorado; rotación (0.1) pendiente |
| 3. `lint` y `test` en verde y documentados | ✅ Tests: 2 140/2 140 (7 saltados) según `ESTADO_PRUEBAS.md`; `lint` no se re-verificó en esta revisión |
| 4. Compra completa sin intervención manual | ⚠️ Script `smoke:e2e` listo; no ejecutado contra staging |
| 5. Webhook inválido o `failed` no altera la orden | ✅ Tests de saga/webhook y 401 por firma inválida |
| 6. Runbook y panel por flujo crítico | ✅ Runbooks y dashboard SLO versionados; panel no verificado en vivo |
| 7. Raíz con ≤ 10 `.md` y `docs/` indexado | ✅ 2 `.md` en raíz + `docs/README.md` |

---

## 6. Nota de honestidad metodológica

- Las comprobaciones de esta reevaluación son de repositorio: estructura de Git, conteo de
  archivos, reglas de ignore, existencia y contenido de código/configuración/scripts/docs.
- **No se ejecutó** `nx run-many --target=test --all --coverage` en esta sesión; el estado
  verde de la suite se toma del informe `ESTADO_PRUEBAS.md` (19/12/2026).
- Las verificaciones «en vivo» (smoke en staging, disparo real de alertas, ejecución de la
  restauración —esta sí registrada el 19/12— y ejecución operativa de conciliación/DLQ) se
  marcan como pendientes salvo la restauración, que tiene evidencia registrada.

**Conclusión:** las cinco fases se ejecutaron con una calidad alta y evidencia verificable.
La nota combinada sube de **76 a 84/100**. Lo que separa al proyecto del objetivo ≥ 88 es
pequeño y bien identificado: rotación de secretos, **protección de rama y CI obligatorio en GitHub**
(el repositorio y el push ya están resueltos desde el 22/12/2026), cerrar las brechas de cobertura
y ejecutar el smoke/alertas en un entorno real.
