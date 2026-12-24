# Reevaluación del plan de mejora — Fases 0 a 5 (segunda revisión)

**Fecha de la evaluación:** 22 de diciembre de 2026
> **Nota posterior (mismo 22/12/2026):** los 7 fallos descritos en este informe se corrigieron
> (sección 4), los `coverageThreshold` se elevaron a los valores medidos y la suite completa quedó en
> verde: **210 suites / 2 663 tests / 0 fallos / 7 saltados**, con cobertura suficiente en los 11
> proyectos (`ecommerce-frontend` branches 60,1 %) y `ESTADO_PRUEBAS.md` actualizado. La evaluación
> se conserva como corte del momento de la revisión.
> **Nota posterior 2 (mismo 22/12/2026):** el ítem **4.1 quedó cerrado con prueba en vivo**:
> Prometheus 2.55.1 + Alertmanager 0.27.0 con los ficheros del repo (validados con `promtool` y
> `amtool`), `ServiceDown` disparada y recibida por notification-service con logs
> `FIRING [CRITICAL]` / `RESOLVED [CRITICAL]` y HTTP 200. Se corrigieron además `/metrics`
> bloqueado por el guard JWT, la etiqueta `channel`→`canal` de `alert_rules.yml`, los matchers de
> `alertmanager-config.yml`, la expansión de `external_labels` y los exporters que faltaban en
> `k8s/observability.yaml`. Evidencia en `docs/operacion/OBSERVABILIDAD.md` §4.1.5.
> **Nota posterior 3 (mismo 22/12/2026):** el **remoto ya existe y el push está hecho**:
> `origin` = `https://github.com/alexis11825/spec-it-mono.git`, `origin/main` = `main` = `01db3d1`
> y la rama `004-web-user-dashboard` está publicada con los commits de cierre (`f324339` alertas 4.1,
> `c369108` CI/SAST, entre otros). El ítem **0.7 pasa de pendiente a parcial**: falta configurar
> **branch protection** en `main`/exigir CI para el merge y comprobar la ejecución real del workflow
> en GitHub. El resto de este informe se conserva como corte del momento de la revisión.
> **Nota posterior 4 (23/12/2026):** el ítem **0.7 queda cerrado ✅**. El repositorio es público y la
> branch protection de `main` está activa (configurada vía API de GitHub): `strict: true`,
> `enforce_admins: true`, force-push deshabilitado y los 6 checks de CI obligatorios
> (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`, `E2E Tests`, `Build`; 0 aprobaciones
> obligatorias al ser un solo mantenedor). El workflow se ejecutó de verdad en el PR #1
> (`004-web-user-dashboard` → `main`): run `51391119165` sobre `c55c433` con los 6 checks en verde
> (deploy/smoke omitidos por `deploy-gate` al no haber secretos de staging) y run `51390443829`
> sobre `a1ce25e`, que fija `@angular/build` 20.3.17 y corrige el fallo de `Build`
> (`this.manifest.allowedHosts is not iterable`). Queda como único P0 abierto la rotación de
> credenciales (0.1) y, como verificación de entorno, los secrets de staging (3.5).
> **Nota posterior 5 (24/12/2026):** se fusionaron en `main` (`8909d8b`) los PR #2 (`7a73d05`,
> suite e2e del gateway completa —13 suites / 119 tests en local—, seed con MFA/email verificado,
> Dockerfiles `node:24-alpine` y tolerancia a BD e2e vacía), PR #3 (`8909d8b`, corrección de specs
> erróneos de notificaciones, pickup, checkout e inventario) y PR #4 (`e5d60f0`, `Lint`, `SAST`,
> `Test`, `E2E` y `Build` en paralelo; solo Docker/deploys conservan dependencias). El smoke E2E
> local pasó 9/9 el 24/12 con gateway/payment-service temporales en modo mock, y se ejecutaron
> `yarn odoo:smoke` ✅, `yarn odoo:smoke2` ✅ y `yarn conciliacion:enzona` ✅ (con `--strict` exit 1
> por 15 diferencias históricas conocidas). Siguen abiertos 0.1 (rotación) y la ejecución real del
> smoke contra staging (3.5). Detalle en `INFORME_CAMBIOS_2026-12-24.md` y `ESTADO_PRUEBAS.md`.
**Plan de referencia:** [`PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`](./PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md) (16/12/2026)
**Evaluación anterior:** [`EVALUACION_FASES_0_A_5_2026-12-21.md`](./EVALUACION_FASES_0_A_5_2026-12-21.md) (84/100)
**Método:** contraste ítem por ítem contra el plan, con verificación directa en el repositorio
(`git ls-files`, `git log`, `git status`, configuración, código y documentos). A diferencia de la
revisión anterior, **en esta sí se re-ejecutó la suite completa con cobertura**
(`npx nx run-many --target=test --all --parallel=3 --coverage --skip-nx-cache`, 21–22/12/2026) y se
midió la cobertura real de cada proyecto a partir de los informes HTML con
`scripts/coverage-summary.ps1`. **La medición incluye los cambios sin commitear del árbol de trabajo**
(es el estado real sobre el que corre CI en local); el último commit (`HEAD`) no los contiene.

---

## 1. Resultado global

| Fase | Ítems del plan | 21/12 | 22/12 | Observaciones |
|---|---|---:|---:|---|
| Fase 0 — Higiene y secretos | 0.1 – 0.7 | 5 / 7 | **6 / 7** | Sin cambios al corte; después **0.7 cerrado** (protección activa + CI verde, ver nota posterior 4) y 0.1 sigue pendiente |
| Fase 1 — Seguridad y autorización | 1.1 – 1.7 | 7 / 7 | **7 / 7** | Sin cambios; HEAD sin commits nuevos |
| Fase 2 — Correctitud del dominio | 2.1 – 2.6 | 6 / 6 | **6 / 6** | Sin cambios |
| Fase 3 — Calidad y pruebas | 3.1 – 3.5 | 3.1, 3.3, 3.4 ✅ · 3.2, 3.5 parciales | **3.3, 3.4 ✅ · 3.2 casi cumplido (10 / 11) · 3.1 ⚠️ 7 fallos nuevos · 3.5 parcial** | La cobertura ya toca el objetivo en 10 de 11 proyectos, pero la suite está en rojo por specs nuevas sin commitear |
| Fase 4 — Operación y observabilidad | 4.1 – 4.5 | 4 / 5 | **4 / 5** | Sin cambios en la evaluación; **4.1 cerrado después con prueba en vivo** (ver nota posterior 2) |
| Fase 5 — Documentación e higiene | 5.1 – 5.5 | 5 / 5 | **5 / 5** | Sin cambios; siguen sin versionar los documentos de cierre de fase |

**Evidencias verificadas el 22/12/2026:**

- `HEAD` sigue en `f3d7d75` (`chore(misc): capturas de pantalla, QR del comercio e higiene final`): **no hay commits nuevos** desde la evaluación del 21/12.
- `git ls-files` → **2 003 archivos versionados** (sin cambios).
- `git remote -v` → **origin = `https://github.com/alexis11825/spec-it-mono.git`** (actualizado tras el push del 22/12/2026): `origin/main` = `01db3d1` y la rama `004-web-user-dashboard` publicada con los commits de cierre (`f324339`, `c369108`, etc.). **Pendiente**: branch protection en `main`, CI obligatorio para el merge y ejecución real del workflow en GitHub (0.7 parcial).
- **Ejecución completa de la suite (22/12/2026):** 11 proyectos, **210 suites** (206 en verde, 3 con fallos, 1 saltada) y **2 663 tests** (2 649 en verde, **7 fallos**, 7 saltados). Tareas fallidas: `order-service:test` (1 test) y `ecommerce-frontend:test` (6 tests).
- **Árbol de trabajo con cambios sin commitear:** 17 archivos versionados modificados (+3 682 / −47 líneas) y 12 archivos sin versionar, de los cuales 10 son specs nuevos y 2 son documentos de fase (`EVALUACION_FASES_0_A_5_2026-12-21.md` y `PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`); este nuevo informe se suma a los no versionados. Además `docs/operacion/Las 5 Fases concluidas.txt` está modificado sin commitear.
- **Cobertura medida (22/12/2026):** `payment-service` 97,92 / 88,81 / 99,53 / 98,31; `order-service` 91,09 / 85,01 / 88,62 / 90,97; `inventory-service` 98,89 / 91,93 / 92,98 / 98,94; `ecommerce-backend` (gateway) 87,24 / 71,69 / 79,30 / 87,44; `ecommerce-frontend` 80,18 / 59,97 / 72,08 / 81,43; `service-auth` 100 / 96,66 / 100 / 100. Detalle completo en la sección 3.
- **11 `jest.config.ts`** con `coverageThreshold`: `inventory-service` ya fijado en **80 / 80 / 80 / 80**; el resto mantiene los valores ratchet anteriores (ver sección 3).
- **`ESTADO_PRUEBAS.md` desactualizado:** sigue reflejando 202 suites / 2 314 tests / 0 fallos y la cobertura del 19/12 para payment, order, gateway, frontend y service-auth (solo se actualizó la fila de inventory-service). La ejecución real de hoy es 210 suites / 2 663 tests / 7 fallos.

---

## 2. Contraste ítem por ítem

### Fase 0 — Higiene de repositorio y secretos

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 0.1 Rotar credenciales | ❌ **Pendiente** | Acción del usuario: clave API de Odoo y credenciales de despliegue (JWT, ENZONA, SMTP, DB). El `.env` local sigue en disco (ignorado por Git). |
| 0.2 Corregir `.gitignore` | ✅ | Sin cambios; `.env.*` con `!.env.example`. |
| 0.3 Plantilla `.env.example` | ✅ | Sin cambios; único `.env*` versionado. |
| 0.4 Versionar el árbol | ✅ | 2 003 archivos versionados; en la rama actual se añadieron y publicaron los commits de tests, CI y alertas (`f324339`, `c369108`). |
| 0.5 Nada sensible versionado | ✅ | Sin cambios en el historial. |
| 0.6 `.gitattributes` | ✅ | Sin cambios. |
| 0.7 Protección de rama | ✅ | Repo público `alexis11825/spec-it-mono`; branch protection activa en `main` (vía API de GitHub, 23/12/2026): `strict: true`, `enforce_admins: true`, force-push deshabilitado, 0 aprobaciones obligatorias y 6 checks obligatorios (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`, `E2E Tests`, `Build`). Workflow verificado en el PR #1: runs `51391119165` (`c55c433`) y `51390443829` (`a1ce25e`) con los 6 checks en verde; `Build` corregido fijando `@angular/build` 20.3.17 en `a1ce25e`. |

### Fase 1 — Seguridad y autorización

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 1.1 Escalada de rol | ✅ | `rol-inmutable.guard.ts` aplicado en `PATCH /users/:id`, con tests. |
| 1.2 Estado real del pago | ✅ | `OrdenSaga.pagoCompletado` filtra `estadoPago !== 'completed'`; webhook `failed` publica `payment.failed`. |
| 1.3 Guards en microservicios | ✅ | `ServiceJwtGuard` como `APP_GUARD` vía `ServiceAuthModule` en los 5 servicios; `service-auth` pasó de 11 a 18 tests en el árbol actual. |
| 1.4 `ValidationPipe` global | ✅ | Gateway y servicios con `whitelist` + `forbidNonWhitelisted`. |
| 1.5 Cupones y descuento en servidor | ✅ | `OptionalJwtAuthGuard` para invitados; `userId` del token; `@Roles('admin')` en cupones; total recalculado y clampeado. |
| 1.6 HMAC y auditoría de webhooks | ✅ | Firma inválida responde 401 con registro `signatureValid: false`. |
| 1.7 `Secret` de k8s | ✅ | `k8s/configmap.yaml` sin credenciales; plantilla `k8s/secrets.example.yaml`. Requiere crear el `Secret` antes de desplegar. |

**Residual de Fase 1:** sigue sin repararse el suite e2e del repo (`testMatch` no cubre `*.e2e-spec.ts`, `globalSetup` espera el gateway en `:3000` y 11 de 12 specs tienen mal la ruta a `AppModule`).

### Fase 2 — Correctitud del dominio

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 2.1 Sobreventa | ✅ | Deducción con `lock: pessimistic_write` (`FOR UPDATE`) + lock Redis en `inventory-sync.service.ts`; cubierto por `inventory-sync-extended.spec.ts`. |
| 2.2 Cron no pisa reservas | ✅ | `stock_pendiente_odoo` se suma al deducir/reponer y se resta en la sincronización; test que lo comprueba. |
| 2.3 Outbox transaccional | ✅ | `QueryRunner` + `startTransaction` en `order.service.ts` y resto de servicios. |
| 2.4 Idempotencia E2E | ✅ | Tests de idempotencia en pago y webhook. |
| 2.5 Reintentos y DLQ | ✅ | `scripts/outbox-dlq.ts` + `REINTENTOS_Y_DLQ.md`. |
| 2.6 Conciliación EnZona ↔ orden | ✅ | `scripts/conciliacion-enzona.ts` + `CONCILIACION_ENZONA.md`. |

### Fase 3 — Calidad y pruebas

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 3.1 Ejecutar suite e informar | ⚠️ **Parcial (regresión)** | Ejecución real del 22/12: **210 suites / 2 663 tests / 7 fallos / 7 saltados**. Los 7 fallos están en 3 specs nuevas sin commitear: `order-service` `analytics.service.spec.ts` (1) y `ecommerce-frontend` `admin.service.coverage.spec.ts` (1) y `checkout.coverage.spec.ts` (5). `ESTADO_PRUEBAS.md` no refleja esta ejecución (sigue con 2 140 tests y 0 fallos). |
| 3.2 Umbrales de cobertura en CI | ✅ **Objetivo medido casi cumplido** | Mecanismo activo en 11 proyectos. Con los tests nuevos, **10 de 11 proyectos cumplen el objetivo** (60 % global; 80 % en payment, order e inventory): payment 97,9/88,8/99,5/98,3; order 91,1/85,0/88,6/91,0; inventory 98,9/91,9/93,0/98,9; gateway 87,2/71,7/79,3/87,4; service-auth 100/96,7/100/100. **`ecommerce-frontend` se queda en 59,97 % de branches (−0,03 pp del 60 %)**. Pendiente: elevar los `coverageThreshold` de los demás proyectos (siguen en valores ratchet antiguos) y arreglar los 7 fallos. |
| 3.3 Rutas de dinero | ✅ | Las 6 rutas con test de servicio y de controlador; payment-service sube a 343 tests y order-service a 302 en el árbol actual. |
| 3.4 Contratos gateway ↔ servicios | ✅ | `gateway-contracts.spec.ts` (12 tests) con DTOs y pipe reales; gateway ahora con 55 suites / 639 tests (4 skip). |
| 3.5 Smoke E2E de staging | ⚠️ **Parcial** | `scripts/smoke-e2e.ts` + `yarn smoke:e2e` + job `smoke-staging` en CI; **no ejecutado contra staging** (requiere servicios arriba y secretos `SMOKE_EMAIL`/`SMOKE_PASSWORD`). |

### Fase 4 — Operación y observabilidad

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 4.1 Alertas desplegadas | ✅ | Verificado en vivo el 22/12/2026 (Prometheus 2.55.1 + Alertmanager 0.27.0 con los ficheros del repo): 17 reglas cargadas, `ServiceDown` disparada, recibida en Alertmanager (`severity=critical`) y en notification-service con logs `FIRING/RESOLVED [CRITICAL]` y `POST /api/v1/alerts` 200. Corregidos `/metrics` (401 por el guard JWT), `channel`→`canal`, matchers de Alertmanager, `expand-external-labels` y exporters en k8s. Detalle en `OBSERVABILIDAD.md` §4.1.5. |
| 4.2 SLO y panel | ✅ | Gauges de outbox en order-service; dashboard Grafana y `SLO.md`. |
| 4.3 Runbooks | ✅ | `RUNBOOKS.md` + 4 runbooks; SQL validado contra base real. |
| 4.4 Backup y restauración | ✅ | Restauración ejecutada el 19/12/2026 (33 tablas, 0 errores); `BACKUP_RESTORE.md` §5. |
| 4.5 Configuración por entorno | ✅ | `FRONTEND_URL`/`CORS_ORIGINS` corregidos; fail-fast con `:?`; `EnvValidatorService` rechaza `localhost`, `*` y SSL inseguro en staging/producción. |

### Fase 5 — Documentación e higiene del monorepo

| # | Estado | Evidencia / Pendiente |
|---|---|---|
| 5.1 Mover informes | ✅ | Informes en `docs/informes/` con prefijo de fecha; raíz con 2 `.md`. |
| 5.2 Separar `docs/` | ✅ | `arquitectura/`, `operacion/`, `informes/`, `decisiones/` + `docs/README.md`. |
| 5.3 ADRs | ✅ | ADR-001 a ADR-004. |
| 5.4 README ↔ docs | ✅ | Enlaces revisados. |
| 5.5 Archivos basura | ✅ | Eliminados `-p/` y `null`; el resto no existía. |

**Pendiente de higiene:** siguen sin versionar `docs/operacion/PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md`, `docs/operacion/EVALUACION_FASES_0_A_5_2026-12-21.md` y este mismo informe; además `Las 5 Fases concluidas.txt` está modificado sin commitear. Los archivos `ErroresPendientesFase0.txt` y `Las5Fasesconcluidas.txt` que citaba la evaluación anterior **no existen** en el árbol actual.

---

## 3. Cobertura medida el 22/12/2026

**Comando:** `npx nx run-many --target=test --all --parallel=3 --coverage --skip-nx-cache`
**Fuente de los porcentajes:** informes HTML generados por Jest, extraídos con
`powershell -File scripts/coverage-summary.ps1`.
**Advertencia:** la medición incluye los specs nuevos **sin commitear** del árbol de trabajo.

| Proyecto | Stmts | Branch | Funcs | Lines | Umbral (S/B/F/L) | Objetivo | Estado vs objetivo |
|---|---|---|---|---|---|---|---|
| payment-service | 97,92 | 88,81 | 99,53 | 98,31 | 72 / 59 / 52 / 75 | 80 | ✅ (todas ≥ 80) |
| order-service | 91,09 | 85,01 | 88,62 | 90,97 | 80 / 64 / 72 / 81 | 80 | ✅ (todas ≥ 80) |
| inventory-service | 98,89 | 91,93 | 92,98 | 98,94 | 80 / 80 / 80 / 80 | 80 | ✅ (todas ≥ 80) |
| ecommerce-backend (gateway) | 87,24 | 71,69 | 79,30 | 87,44 | 72 / 57 / 63 / 73 | 60 | ✅ |
| notification-service | 81,64 | 71,01 | 64,40 | 81,15 | 77 / 66 / 60 / 77 | 60 | ✅ |
| product-service | 92,62 | 70,97 | 88,88 | 93,60 | 70 / 60 / 60 / 71 | 60 | ✅ |
| ecommerce-frontend | 80,18 | **59,97** | 72,08 | 81,43 | 68 / 43 / 59 / 69 | 60 | ⚠️ branches −0,03 pp |
| env-validator | 93,26 | 87,67 | 100 | 96,62 | 91 / 86 / 95 / 93 | 60 | ✅ |
| observability | 81,11 | 60,65 | 68,75 | 80,00 | 78 / 60 / 66 / 77 | 60 | ✅ |
| service-auth | 100 | 96,66 | 100 | 100 | 60 / 60 / 50 / 60 | 60 | ✅ |
| shared-models | 100 | 100 | 100 | 100 | 95 / 95 / 95 / 95 | 60 | ✅ |

**Lectura:**

- **Objetivo de cobertura prácticamente cumplido:** 10 de 11 proyectos lo alcanzan en las cuatro
  métricas; el único hueco es `ecommerce-frontend` en branches (59,97 % frente a 60 %). Los tres
  servicios de dinero (`payment`, `order`, `inventory`) superan el 80 % en todas las métricas.
- **Salto frente a la ejecución registrada del 19/12:** payment 75,2 → 97,9 % stmts (funcs 57,1 → 99,5);
  order 83,6 → 91,1 % (branches 64,7 → 85,0); inventory 44,5 → 98,9 % (branches 20,5 → 91,9);
  gateway 75,2 → 87,2 % (branches 57,2 → 71,7); frontend 71,1 → 80,2 % (branches 43,2 → 60,0);
  service-auth 95,7 → 100 % (funcs 50 → 100). El mérito principal son los specs nuevos sin commitear
  (payment +184 tests, order +40, gateway +38, frontend +80, service-auth +7, inventory +174).
- **Pendiente para consolidar el 3.2:** (1) corregir los 7 tests en rojo; (2) commitear los specs para que
  la mejora entre en `HEAD`; (3) subir los `coverageThreshold` al objetivo (hoy solo inventory está en
  80/80/80/80; el resto conserva el suelo ratchet).

---

## 4. Fallos nuevos: detalle y diagnóstico

Los 7 fallos están en archivos tocados en el árbol de trabajo actual (modificados o sin versionar), no en
código ya versionado:

| Proyecto | Spec | Tests fallidos | Causa observada | Lectura |
|---|---|---:|---|---|
| order-service | `src/app/analytics.service.spec.ts` (modificado) | 1 | *«calcula KPIs, series, desgloses y margen con datos de las tres ventanas»*: `serieDiaria` no contiene el punto de hoy (`actual === 100`). `rango()` fija `desde` a medianoche **local** y `series()` etiqueta los días con `isoDia()` en **UTC**; fuera de UTC la serie diaria se desplaza un día y falta el día en curso. | **Probable bug real de zona horaria** en `analytics.service.ts`, expuesto por el test nuevo (solo pasa en máquinas en UTC o con la fecha alineada). |
| ecommerce-frontend | `src/app/features/admin/admin.service.coverage.spec.ts` (sin versionar) | 1 | *«conciliación: subir Excel…»*: `FormData.append('archivo', archivo, archivo.name)` lanza `TypeError: parameter 2 is not of type 'Blob'` en jsdom porque el `File` de prueba no es un `Blob` real. | Fallo del mock del test. |
| ecommerce-frontend | `src/app/features/checkout/checkout.coverage.spec.ts` (sin versionar) | 5 | Expectativas desalineadas con el componente actual: `metodoPagoLabel()` devuelve la clave i18n `checkout.success.transfermovil` (se espera `Transfermovil`); `puntoRecogidaSeleccionadoId()` devuelve `null` (se espera 2); `localidadesProvincia()` queda vacío (se esperan 2 elementos y descartar respuestas obsoletas); el fallback de nombre/descripción llega vacío (se espera `Producto 1`). | Revisar si el fallo es del test (mocks/expectativas) o del componente; en ambos casos bloquea el verde de la suite. |

**Consecuencia:** el último estado registrado en `ESTADO_PRUEBAS.md` (19/12, verde) ya no describe el
árbol actual. CI falla hoy en `order-service:test` y `ecommerce-frontend:test` antes de evaluar los
umbrales de cobertura (de todas formas, todo proyecto supera su umbral configurado actual).

---

## 5. Nueva puntuación

Se mantienen los mismos criterios y escala (0–100) del plan y de la evaluación anterior. La nota
combinada conserva el carácter holístico; como referencia, la media de los nueve criterios técnicos
es **83,8/100** (antes 83,2).

| Criterio | 16/12/2026 | 21/12/2026 | 22/12/2026 | Δ vs 21/12 | Motivo |
|---|---:|---:|---:|---:|---|
| Alcance funcional y complejidad del dominio | 88 | 88 | **88** | 0 | Sin cambios de alcance |
| Arquitectura (patrones y fronteras de servicio) | 85 | 88 | **88** | 0 | Sin cambios |
| Calidad y consistencia del backend | 72 | 84 | **84** | 0 | Sin cambios de código productivo |
| Calidad del frontend | 75 | 76 | **77** | +1 | Cobertura del frontend a 80,2/60,0/72,1/81,4, pero 6 tests nuevos del frontend en rojo |
| Estrategia de pruebas | 68 | 83 | **88** | +5 | Objetivo de cobertura alcanzado en 10/11 (payment, order e inventory > 80 %); 2 663 tests ejecutados; restan: 7 fallos, informe sin refrescar y smoke sin ejecutar |
| CI/CD e infraestructura | 80 | 84 | **84** | 0 | Umbrales sin subir salvo inventory; CI sigue sin ejecutarse en remoto |
| Documentación | 74 | 89 | **88** | −1 | `ESTADO_PRUEBAS.md` quedó desactualizado frente a la ejecución real (2 140 vs 2 663 tests; 0 vs 7 fallos) |
| **Proceso y control de versiones** | **25** | **76** | **76** | 0 | Al corte: tests/docs sin commitear; después se commitearon y publicaron en GitHub (`origin` + push de la rama). Sigue faltando branch protection |
| Postura de seguridad | 58 | 81 | **81** | 0 | Sin cambios; **rotación (0.1) pendiente** y `.env` local en texto plano |
| **Complejidad** | **84** | **85** | **85** | 0 | Sin cambios |
| **Profesionalismo** | **71** | **83** | **83** | 0 | Más evidencia y honestidad en el informe, compensadas por la suite en rojo y el trabajo sin versionar |
| **Nota combinada** | **76** | **84** | **85** | **+1** | |

### Lectura frente a los hitos del plan

| Hito esperado | Nota esperada | Realidad |
|---|---:|---|
| Fase 0 completa | 83 | **No completa**: 0.1 pendiente y 0.7 parcial (remoto + push ✅; falta branch protection/CI obligatorio) (proceso 76, seguridad 81) |
| Fases 0 + 1 | 86 | Fase 1 cerrada; Fase 0 a medias |
| Fases 0–3 | 89 | Fase 3 casi cerrada (cobertura 10/11, pero 7 fallos, umbrales sin subir y smoke pendiente) y Fase 0 sin 0.1 ni protección de rama → **85** |
| Fases 0–5 | 92 | No alcanzado: faltan 0.1, la protección de rama de 0.7, suite en verde y verificaciones en vivo |

**Nueva nota combinada: 85/100 (+1 respecto a 84).**

El avance técnico de esta revisión es grande (la cobertura de los servicios de dinero pasó de parcial a
superar el 80 %), pero al corte queda **retenido por tres hechos**: la suite está roja por 7 tests
nuevos, los specs que producen la mejora no están commiteados y los bloqueantes P0 (rotación y,
entonces, remoto) siguen abiertos. Con los tests corregidos, el trabajo commiteado y el repo ya
publicado en GitHub (nota posterior 3), la nota debe subir a 88–89; el 92 sigue exigiendo cerrar
además 0.1, la protección de rama de 0.7 y las verificaciones en vivo.

---

## 6. Pendientes priorizados

### P0 — Bloqueantes para cerrar el plan

1. **0.1 Rotación de credenciales**: rotar la clave API de Odoo y las credenciales de despliegue
   (JWT, ENZONA, SMTP, PostgreSQL) donde vivan sus valores reales.
2. **0.7 Protección de rama — ✅ HECHA el 23/12/2026**: branch protection activa en `main` con
   6 checks obligatorios (`Dependency Audit`, `Lint`, `SAST Scan`, `Test`, `E2E Tests`, `Build`),
   `enforce_admins: true` y PR obligatorio (0 aprobaciones); CI verificado en verde en el PR #1
   (`51391119165`, commit `c55c433`). Detalle en la nota posterior 4.

### P1 — Cerrar la Fase 3 y consolidar la mejora

3. **Arreglar los 7 tests en rojo** (sección 4):
   - `order-service`: corregir la coherencia local/UTC de la serie diaria en `analytics.service.ts`
     (o su test) — es el único fallo que apunta a código productivo.
   - `ecommerce-frontend`: ajustar el mock de `File`/`FormData` en `admin.service.coverage.spec.ts` y
     revisar las expectativas de `checkout.coverage.spec.ts`.
4. **Commitear el trabajo pendiente** (17 archivos modificados + 10 specs nuevos + documentos de fase) y
   **actualizar `ESTADO_PRUEBAS.md`** con la ejecución real: 210 suites, 2 663 tests, 7 saltados y la
   tabla de cobertura de la sección 3. Volver a ejecutar `nx run-many --target=lint --all` completo
   (en esta revisión solo se verificó `nx lint inventory-service` → 0 errores; warnings preexistentes).
5. **Elevar los `coverageThreshold`** al objetivo o a un ratchet actualizado: payment a 80/80/80/80,
   order a 80/80/80/80 (o 90/84/87/90), gateway y service-auth/product/notification/observability/
   env-validator al 60 % en todas las métricas, y frontend a 60 % de branches tras corregir los tests
   (hoy 59,97 %). `inventory-service` ya está en 80/80/80/80.
6. **3.5 Smoke E2E**: ejecutar `yarn smoke:e2e` contra staging con `SMOKE_EMAIL`/`SMOKE_PASSWORD` y
   registrar la salida del job `smoke-staging`.
7. **4.1 Prueba en vivo de alertas — ✅ HECHA el 22/12/2026**: `ServiceDown` disparada y recibida en
   notification-service (`FIRING/RESOLVED [CRITICAL]`, HTTP 200); evidencia en `OBSERVABILIDAD.md`
   §4.1.5 y comprobación repetible con `yarn alert:verify`.
8. **Reparar el suite e2e del repo**: `testMatch` de `*.e2e-spec.ts`, `globalSetup` y las 11 rutas
   erróneas a `AppModule` para que `nx e2e` sea ejecutable.
9. **Higiene de cierre**: commitear o mover los documentos de fase sin versionar (plan, evaluación
   anterior y esta) y versionar `Las 5 Fases concluidas.txt`.

### P2 — Operación

10. Crear el `Secret` `ecommerce-secrets` en k8s antes de aplicar manifiestos.
11. Ejecutar y registrar en staging los scripts operativos de conciliación y reproceso de DLQ.

---

## 7. Definición de terminado del plan (§7)

| Criterio | Estado |
|---|---|
| 1. `git clone` trae > 500 archivos | ✅ Remoto GitHub con `main` (`01db3d1`) y rama `004-web-user-dashboard` publicados; 2 003+ archivos versionados |
| 2. Ningún secreto en árbol ni historial | ⚠️ Historial limpio y `.env` ignorado; rotación (0.1) pendiente |
| 3. `lint` y `test` en verde y documentados | ✅ CI en verde (run `51391119165`, commit `c55c433`): `Lint`, `Test` y `E2E Tests` success; `ESTADO_PRUEBAS.md` actualizado (210 suites / 2 663 tests, 0 fallos, 7 saltados) |
| 4. Compra completa sin intervención manual | ⚠️ Script `smoke:e2e` listo; no ejecutado contra staging |
| 5. Webhook inválido o `failed` no altera la orden | ✅ Tests de saga/webhook y 401 por firma inválida |
| 6. Runbook y panel por flujo crítico | ✅ Runbooks y dashboard SLO versionados; panel no verificado en vivo |
| 7. Raíz con ≤ 10 `.md` y `docs/` indexado | ✅ 2 `.md` en raíz + `docs/README.md` |

---

## 8. Nota de honestidad metodológica

- **Sí se ejecutó la suite completa** el 22/12/2026 con cobertura y `--skip-nx-cache`; los conteos y
  porcentajes de este documento salen de esa ejecución (log de Nx/Jest y extractor de los informes
  HTML). El resultado fue **no verde**: 7 tests fallidos en 2 de los 11 proyectos.
- **La medición incluye cambios no commiteados** del árbol de trabajo (17 archivos modificados y 10
  specs nuevos). `HEAD` sigue en `f3d7d75`; al hacer `git clone` hoy no estarían ni los tests nuevos ni
  la cobertura medida.
- **No se ejecutó** `nx run-many --target=lint --all`: solo el lint de `inventory-service` (0 errores,
  warnings preexistentes).
- **Verificaciones en vivo** (smoke contra staging, disparo real de alertas, `Secret` de k8s, scripts de
  conciliación/DLQ en producción) siguen pendientes; la restauración de backup tiene evidencia
  registrada del 19/12.
- Sobre las fases 0, 1, 2, 4 y 5 se comprobó que no hubo deriva respecto a la evaluación del 21/12
  (mismo `HEAD`, mismos documentos sin versionar); después de esa comprobación se configuró `origin`
  y se publicó la rama (`f324339`, `c369108`). La evidencia detallada de esas fases es la de dicha
  evaluación.

**Conclusión:** el objetivo de cobertura de la Fase 3 está prácticamente cumplido en los hechos
(10 de 11 proyectos, y los tres servicios de dinero por encima del 80 %), con `inventory-service`
ya consolidado en el 80 % y un salto notable en `payment`, `order`, gateway, frontend y `service-auth`.
Sin embargo, el árbol al corte **no está en verde** (7 tests nuevos fallidos, luego corregidos), la
mejora **no estaba commiteada** (hoy sí, y publicada en GitHub) y sigue abierto como P0 la rotación
de secretos (0.1), mientras de 0.7 queda solo la protección de rama/CI obligatorio. La nota combinada
sube de **84 a 85/100**; al corregir los tests, commitear y actualizar el informe debe situarse en
88–89, y el 92 exige cerrar además 0.1 y la parte restante de 0.7.
