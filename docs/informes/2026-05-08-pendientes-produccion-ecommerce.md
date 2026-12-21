---
name: Pendientes de producción en ecommerce-enterprise
description: Registro histórico del audit de mayo/2026 y su estado real a diciembre/2026 (documento superado por la auditoría de diciembre/2026)
type: project
---

# Puntos Pendientes para Producción — ecommerce-enterprise (histórico)

> **Documento histórico.** Recoge el audit del **8 de mayo de 2026** (25 items).
> **No usar como lista de pendientes.** La auditoría vigente es
> [`2026-12-10-auditoria-refactor-produccion.md`](./2026-12-10-auditoria-refactor-produccion.md), con estado a 11/12/2026.
>
> A fecha **12/12/2026**, 23 de los 25 items están resueltos o dejaron de aplicar.
> Solo siguen abiertos dos puntos bajos de tipado (ver §4).

---

## 1. Estado real por item

| # | Problema original | Estado 12/12/2026 | Evidencia |
|---|-------------------|-------------------|-----------|
| 1 | Fallback `JWT_SECRET \|\| 'change-this-in-production'` en `jwt.strategy.ts` | ✅ Resuelto | `jwt.strategy.ts` usa `secretOrKeyProvider` con `getRequiredEnv('JWT_SECRET')` |
| 2 | Fallbacks de `JWT_REFRESH_SECRET` en `auth.service.ts` | ✅ Resuelto | `getRequiredEnv('JWT_REFRESH_SECRET')` (líneas 164 y 424) |
| 3 | Fallback de `JWT_SECRET` en `auth.module.ts` | ✅ Resuelto | Ya no hay fallbacks; la clave se exige al arrancar |
| 4 | Contraseña `123456` hardcodeada en el seed | ✅ Resuelto | `seed.service.ts` lee `SEED_USER_PASSWORD` vía `getRequiredEnv` y bloquea el seed con `NODE_ENV=production` |
| 5 | `JWT_SECRET` placeholder en `.env` | ✅ Resuelto | `.env` local tiene un secreto real; `.env.example` va vacío a propósito |
| 6 | Credenciales `your_*` de EnZona | ✅ Resuelto | `EnvValidatorService` las exige; en despliegue viven en el Secret de k8s |
| 7 | Credenciales SMTP placeholder | ✅ Resuelto | Validadas por entorno; sin placeholders en `.env.staging`/`.env.production` |
| 8 | Outbox en memoria (`private mensajes: OutboxMensaje[] = []`) | ✅ Resuelto | Outbox en PostgreSQL + publicación por Redis Streams con DLQ (commit `80e7409`) |
| 9 | `ssl: { rejectUnauthorized: false }` | ✅ Resuelto | `libs/db/src/typeorm-config.ts` usa `rejectUnauthorized: true` (con specs) |
| 10 | `res.redirect(307, proxyUrl)` en SSR | ✅ Resuelto | `frontend/src/server.ts` usa `http-proxy-middleware` (`target: BACKEND_URL`) |
| 11 | `inventory-event-listener` solo hacía log | ✅ Resuelto | Sustituido por reserva de stock (`stock-reservation.entity.ts`) y deducción por `payment.completed` |
| 12 | `order-event-listener` solo hacía log | ✅ Resuelto | Transiciones de estado reales en `order-service` (`events/`, `saga/`) |
| 13 | Auditoría en memoria | ✅ Resuelto | `evento-auditoria.entity.ts` + migraciones |
| 14 | Health checks `stub` | ✅ Resuelto | `@project/health` con ping real a Redis/BD/Odoo (`HealthModule.forRoot({...})`) |
| 15 | `profile.component.ts` fingía guardar | ✅ Resuelto | Llama a `UserProfileService.actualizarPerfil()` |
| 16 | `settings.component.ts` cambio de contraseña pendiente | ✅ Resuelto | `profileService.cambiarPassword()` implementado |
| 17 | `settings.component.ts` preferencias sin persistir | ✅ Resuelto | `guardarConfiguracion()` persiste en el backend |
| 18 | URLs `localhost` para servicios internos en el proxy | ✅ Resuelto | Gateway usa `*_SERVICE_URL`; `EnvValidatorService` las exige en producción |
| 19 | Defaults `localhost:8069` en `libs/odoo-client` | ⚠️ Parcial | Persiste `config.get('ODOO_URL', 'http://localhost:8069')`, pero `EnvValidatorService` exige `ODOO_URL` en todos los entornos |
| 20 | `enzona-sdk` continuaba sin credenciales | ✅ Resuelto | `enzona.service.ts` lanza excepción si no hay credenciales válidas |
| 21 | `synchronize: !isProduction` | ✅ Resuelto | `synchronize: false` (solo migraciones) |
| 22 | Fallback `BACKEND_URL \|\| 'http://localhost:3000'` en SSR | 🔵 Abierto (aceptado) | `frontend/src/server.ts:40`; aceptable en SSR, ver §4 |
| 23 | `server_name localhost` en `nginx.conf` | ✅ Resuelto | `server_name _;` con comentario de sustitución por dominio en el deploy |
| 24 | `as any` en `typeorm-exception.filter.ts` | 🔵 Abierto | Tipado laxo residual (ver §4) |
| 25 | `as any` en `data-source.ts` | 🔵 Abierto | Tipado laxo residual (ver §4) |

---

## 2. Qué cambió desde mayo/2026

- **Outbox**: de array en memoria a tabla PostgreSQL con publicación por Redis Streams y DLQ.
- **Persistencia**: `synchronize: false` en todos los entornos; solo migraciones.
- **Observabilidad**: health checks reales, logger JSON estructurado y auditoría en base de datos.
- **Seguridad**: sin secretos con fallback, SSL verificado (`rejectUnauthorized: true`) y `EnvValidatorService` que falla al arrancar si falta configuración crítica.
- **Pagos**: ver [`REINTENTOS_Y_DLQ.md`](../operacion/REINTENTOS_Y_DLQ.md), [`CONCILIACION_ENZONA.md`](../operacion/CONCILIACION_ENZONA.md) y la sección de pagos del [`README`](../../apps/ecommerce-enterprise/README.md).

---

## 3. Cómo se cerró el resto

Los items 1–21 y 23 se resolvieron entre agosto y diciembre de 2026. El detalle de
los cambios de diciembre (C1–C4, A7 y A8 de la auditoría vigente) está en
el resumen de la Round 27 en el [`README`](../../apps/ecommerce-enterprise/README.md#round-27--auditoría-de-producción-c1c4-resueltos-y-lint-en-backend-11122026).

---

## 4. Pendientes vivos (12/12/2026)

Ninguno es bloqueante de producción; pertenecen a la fase de limpieza (M1–M5) de
[`2026-12-10-auditoria-refactor-produccion.md`](./2026-12-10-auditoria-refactor-produccion.md):

1. `frontend/src/server.ts:40` — fallback `BACKEND_URL || 'http://localhost:3000'`.
   Correcto para SSR local, pero conviene registrar una advertencia cuando se use el default.
2. `as any` residual en `typeorm-exception.filter.ts` y en los `data-source*.ts` de la raíz.
   Forman parte del recuento global de `any` (283 a 10/12/2026) que la fase 6 debe reducir.
