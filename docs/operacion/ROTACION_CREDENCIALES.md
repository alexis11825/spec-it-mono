# Runbook — Rotación de credenciales (ítem 0.1 del plan de mejora)

**Estado:** rotación local (dev) completada el 24/12/2026 (ver §4.1); staging y
producción pendientes de ejecución (acción del usuario).
**Última revisión:** 24/12/2026
**Ítems del plan relacionados:** 0.1 (rotación de credenciales), 0.5 (nada sensible versionado)
**Referencias:** [SECURITY.md](./SECURITY.md) §3 (rotación de secrets JWT sin downtime),
[PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md](./PLAN_MEJORA_ECOMMERCE_ENTERPRISE.md), evaluación
[EVALUACION_FASES_0_A_5_2026-12-22.md](./EVALUACION_FASES_0_A_5_2026-12-22.md).

> **Regla de oro:** los valores nuevos nunca se escriben en este documento, en el repositorio, en
> commits, en capturas ni en el chat. Van directos al gestor de secretos del entorno
> (`.env.staging`/`.env.production` en el servidor o `Secret` de k8s) y a la checklist solo se anota
> fecha y responsable.

---

## 1. Estado verificado el 22/12/2026

| Comprobación | Resultado |
|---|---|
| `.env` local (ignorado por Git) | Sin valores reales: todas las variables sensibles están vacías; solo hay constantes no sensibles (`TRANSFERMOVIL_BANK`, `TRANSFERMOVIL_CURRENCY`) y una línea suelta sin clave (`U6TbRw=…`). Se puede borrar esa línea y rellenar `.env` solo si se levanta el entorno en local. |
| `.env.staging` / `.env.production` | **No existen en esta máquina**; viven en los servidores de despliegue. |
| `k8s/secrets.example.yaml` | Solo contiene placeholders `CHANGE_ME`; el `Secret` real `ecommerce-secrets` se crea fuera del repo. |
| `git ls-files` | El único `.env*` versionado es `.env.example`; el historial nunca tuvo secretos (ítem 0.5 ✅). |
| Odoo local | Escucha en `localhost:8069`; no hay credenciales de administrador en `.env` para revocar/crear API keys desde aquí. |
| CLI de GitHub / remoto | `origin` = `https://github.com/alexis11825/spec-it-mono.git` configurado y rama `004-web-user-dashboard` publicada; branch protection activa en `main` (ítem 0.7 ✅). El push usa un PAT guardado fuera del repo (`C:\Users\Alexis\.github_token\github_token.txt`); no hay `gh` instalado. |

**Por qué hay que rotar:** la clave API de Odoo estuvo escrita en claro en
`scripts/list-wh-stock.ts` hasta la Fase 0 (se pasó a leer `ODOO_USER`/`ODOO_API_KEY` del entorno;
nunca llegó al historial de Git) y durante la Fase 1 se identificaron credenciales de EnZona en
archivos `.env.production`/`.env.staging` de otros entornos. Aunque el árbol y el historial están
limpios a día de hoy, una credencial que estuvo en texto plano se considera comprometida.

---

## 2. Inventario de credenciales a rotar

| Credencial | Variables | Dónde vive | Rotarla en |
|---|---|---|---|
| API key de Odoo | `ODOO_API_KEY` (usuario `alexis11824@gmail.com`) | `.env` local, `.env.staging`/`.env.production`, `Secret` k8s `ecommerce-secrets` | Odoo → Mi perfil → Seguridad de la cuenta → Claves API |
| Secrets JWT | `JWT_SECRET`, `JWT_REFRESH_SECRET` | Igual que la anterior; debe ser la **misma** en gateway y microservicios | Generar clave nueva en cada entorno (procedimiento de `SECURITY.md` §3) |
| EnZona | `ENZONA_API_KEY`, `ENZONA_SECRET`, `CONSUMER_KEY`, `CONSUMER_SECRET`, `ENZONA_MERCHANT_UUID`, `ENZONA_USERNAME`/`ENZONA_PASSWORD` (legacy), `ENZONA_FUNDING_SOURCE_UUID` | `.env.staging`/`.env.production`, `ecommerce-secrets`, `.env` local | Portal de comercio de EnZona (Bulevar EnZona) |
| Transfermovil | `TRANSFERMOVIL_API_KEY`, `TRANSFERMOVIL_SECRET`, `TRANSFERMOVIL_MERCHANT_UUID`, `TRANSFERMOVIL_USERNAME`/`TRANSFERMOVIL_PASSWORD`, `TRANSFERMOVIL_TERMINAL_ID` | `.env.staging`/`.env.production`, `ecommerce-secrets` | Portal de comercio de Transfermovil |
| SMTP / correo | `SMTP_PASS`, `SMTP_USER`; si se usa Gmail API: `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | `.env.staging`/`.env.production`, `ecommerce-secrets` | Panel del proveedor SMTP (contraseña de aplicación) o Google Cloud Console / cuenta de Google |
| PostgreSQL | `DB_PASSWORD` (y `DB_USERNAME` si se cambia el usuario) | `.env.staging`/`.env.production`, `ecommerce-secrets`, cadenas de conexión de compose/k8s | `ALTER ROLE ... WITH PASSWORD` en la base de cada entorno |
| Redis | `REDIS_PASSWORD` | `.env.staging`/`.env.production`, `ecommerce-secrets`, configuración de Redis | `redis.conf` / `CONFIG SET requirepass` de cada entorno |
| LLM (opcional) | `OPENROUTER_API_KEY` | `.env` local / frontend si aplica | Panel de OpenRouter: revocar la clave y crear otra |
| Usuario semilla del panel | `SEED_USER_PASSWORD` | `.env.staging`/`.env.production`, `ecommerce-secrets` | Cambiar la contraseña del usuario admin en la aplicación |
| Secretos de CI/CD | `STAGING_URL`, `STAGING_HOST`, `STAGING_USER`, `STAGING_SSH_KEY`, `PRODUCTION_HOST`, `PRODUCTION_USER`, `PRODUCTION_SSH_KEY`, `SMOKE_EMAIL`, `SMOKE_PASSWORD`, `SEMGREP_APP_TOKEN` | GitHub Actions → Settings → Secrets and variables | GitHub → Settings → Secrets (rotar/regenerar los que se consideren expuestos) |

---

## 3. Procedimiento por credencial

### 3.1 API key de Odoo (`ODOO_API_KEY`)

1. Entrar en Odoo (administración) con el usuario `alexis11824@gmail.com`.
2. **Mi perfil → Seguridad de la cuenta → Claves API**: localizar la clave antigua y **revocarla**.
3. Crear una clave nueva (nombre descriptivo, p. ej. `ecommerce-2026-12`) y copiarla al portapapeles.
4. Actualizar `ODOO_API_KEY` en:
   - `.env` local (dev) si se usa,
   - `.env.staging` y `.env.production` de los servidores,
   - `kubectl -n ecommerce create secret generic ecommerce-secrets ... --dry-run=client -o yaml | kubectl apply -f -` (o el gestor externo con que se gestione) en cada clúster.
5. Reiniciar los servicios que usan Odoo (product-service, order-service, inventory-service, payment-service,
   notification-service) para que carguen la variable nueva.
6. Verificar:
   - Autenticación y lectura con la clave nueva: `yarn odoo:smoke` (lee `ODOO_URL`, `ODOO_DB`,
     `ODOO_USER`, `ODOO_API_KEY` del entorno; debe devolver uid y productos).
   - La clave anterior debe fallar (`common.authenticate` sin uid); guardar la evidencia en la checklist.
   - `yarn env:check:staging` / `yarn env:check:prod` sin errores.

### 3.2 JWT (`JWT_SECRET`, `JWT_REFRESH_SECRET`)

Seguir el procedimiento de [SECURITY.md](./SECURITY.md) §3 (rotación sin downtime):

1. Generar una clave nueva por entorno:
   ```bash
   openssl rand -base64 48
   # Alternativa con Node en cualquier plataforma:
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   ```
2. En el entorno (`.env.*` / `ecommerce-secrets`) mover los valores actuales a
   `JWT_SECRET_PREVIOUS` y `JWT_REFRESH_SECRET_PREVIOUS`, y escribir la clave nueva en
   `JWT_SECRET` y `JWT_REFRESH_SECRET`. **La misma pareja en gateway y los 5 microservicios.**
3. Reiniciar todos los servicios a la vez: los tokens firmados con la clave anterior siguen siendo
   válidos durante la gracia.
4. A los **7 días** (expiración máxima del refresh token), eliminar las variables `*_PREVIOUS` y
   reiniciar de nuevo.
5. Verificar: login + una petición autenticada funciona; un token emitido antes de la rotación
   sigue válido durante la gracia; tras retirar `*_PREVIOUS`, ese token devuelve 401.

### 3.3 EnZona (`ENZONA_*`, `CONSUMER_*`)

1. En el portal de comercio de EnZona, regenerar las credenciales de API y las de consumidor
   (`ENZONA_API_KEY`, `ENZONA_SECRET`, `CONSUMER_KEY`, `CONSUMER_SECRET`); si aplica, rotar también
   usuario/contraseña legacy y el UUID de cuenta (`ENZONA_FUNDING_SOURCE_UUID`).
2. Actualizar `.env.staging`/`.env.production` y el `Secret` de k8s del entorno correspondiente;
   mantener `ENZONA_REJECT_UNAUTHORIZED=true` en staging/producción.
3. Verificar en modo sandbox/mock del entorno que: crear un pago (`POST /api/v1/payments/create`)
   responde con URL/QR, y un pago de prueba (o simulado con `ENZONA_MOCK=true` si es el modo
   vigente del entorno) completa el flujo sin 401/403 de la pasarela. Revisar logs de `payment-service`.
4. `yarn env:check:staging` / `yarn env:check:prod` sin errores y reinicio de `payment-service`.

### 3.4 Transfermovil

1. Regenerar la API key/secret y credenciales de comercio en el portal de Transfermovil.
2. Actualizar variables `TRANSFERMOVIL_*` en `.env.*` y en `ecommerce-secrets`; verificar
   `TRANSFERMOVIL_REJECT_UNAUTHORIZED=true` en entornos publicados.
3. Probar la consulta de información de pago y un flujo mock/sandbox del entorno; revisar logs.

### 3.5 SMTP / Gmail

1. Si se usa contraseña de aplicación SMTP: revocarla en la cuenta del proveedor y crear una nueva;
   actualizar `SMTP_PASS`.
2. Si se usa Gmail API OAuth: revocar el cliente/refresh token en Google Cloud Console/Acount
   y emitir uno nuevo; actualizar `GMAIL_CLIENT_SECRET` y `GMAIL_REFRESH_TOKEN`.
3. Verificar: disparar un correo de prueba (registro/reset de contraseña) y confirmar recepción en
   los logs de notification-service; `yarn env:check:*` sin errores.

### 3.6 PostgreSQL (`DB_PASSWORD`) y Redis (`REDIS_PASSWORD`)

1. Generar la nueva contraseña y aplicarla en la base:
   ```sql
   ALTER ROLE <usuario> WITH PASSWORD '<contraseña-nueva>';
   ```
2. Actualizar `DB_PASSWORD` en `.env.staging`/`.env.production`, en `ecommerce-secrets` y en
   cualquier cadena de conexión de `docker-compose*.yml` o manifiesto de k8s del entorno.
3. Hacer lo análogo en Redis (`requirepass` en `redis.conf` o `CONFIG SET requirepass ...`).
4. Reiniciar los servicios, verificar `/health` y `yarn smoke:e2e` si el entorno está levantado;
   confirmar que las conexiones con la contraseña anterior fallan.

### 3.7 Resto (LLM y usuario semilla)

- `OPENROUTER_API_KEY`: revocar en OpenRouter y crear una nueva; actualizar el `.env` donde se use.
- `SEED_USER_PASSWORD`: cambiar la contraseña del usuario semilla/admin en la aplicación (o
  recrearlo) y actualizar el `Secret` si el arranque lo vuelve a usar.

---

## 4. Checklist de ejecución

### 4.1 Progreso — rotación local (dev), 24/12/2026

Rotación del entorno local completada el 24/12/2026. Los valores se generaron con
`node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"` (JWT) y
`randomBytes(24).toString('base64url')` (restos), se aplicaron en su sitio y **no se
escriben en este documento**:

| Credencial | Aplicada en | Verificación |
|---|---|---|
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | `.env` local (dev) | Preflight `node scripts/validate-env.mjs .env` sin errores de secrets |
| `DB_PASSWORD` | PostgreSQL local (`ALTER ROLE postgres WITH PASSWORD`) | Login con la nueva clave OK; las claves anteriores (`alexis` del `.env`, desfasada, y la contraseña real vigente) ya fallan |
| `REDIS_PASSWORD` | Redis local (`CONFIG SET requirepass` + línea `requirepass` en `C:\Redis\redis.conf`) | `PING` con la nueva → `PONG`; sin clave → `NOAUTH` |
| `SEED_USER_PASSWORD` | `.env` local + `UPDATE users SET password_hash` (49 usuarios de prueba, bcrypt 10 rounds) | Hash verificado con la misma lib `bcrypt` que usa la app |

Notas:

- La contraseña vigente de PostgreSQL local era `postgres`; el valor `alexis` que había en el
  `.env` estaba desfasado y ya no autenticaba.
- `SeedService` salta si la tabla `users` no está vacía, por lo que la contraseña del admin local
  se aplicó con un `UPDATE` directo sobre `users.password_hash`.
- El stack local (3000–3005) no estaba corriendo al aplicar; al arrancarlo leerá el `.env` nuevo.
  Redis debe reiniciarse con `redis-server.exe redis.conf` (como hace `dev.bat`) para que la
  `requirepass` persista.
- Staging y producción siguen pendientes (filas 4–13 de la checklist).

Marcar cada fila al terminar y anotar la fecha; no escribir valores.

| # | Credencial / entorno | Rotada en origen | Actualizada en `.env.*` / Secret | Verificada (prueba) | Fecha / responsable |
|---|---|---|---|---|---|
| 1 | Odoo `ODOO_API_KEY` — dev | ☐ | ☐ | ☐ | |
| 2 | Odoo `ODOO_API_KEY` — staging | ☐ | ☐ | ☐ | |
| 3 | Odoo `ODOO_API_KEY` — producción | ☐ | ☐ | ☐ | |
| 4 | `JWT_SECRET` / `JWT_REFRESH_SECRET` — staging (con `*_PREVIOUS`) | ☐ | ☐ | ☐ | |
| 5 | `JWT_SECRET` / `JWT_REFRESH_SECRET` — producción (con `*_PREVIOUS`) | ☐ | ☐ | ☐ | |
| 6 | Retirar `*_PREVIOUS` tras 7 días | ☐ | ☐ | ☐ | |
| 7 | EnZona (`API_KEY`/`SECRET`/`CONSUMER_*`) — staging y producción | ☐ | ☐ | ☐ | |
| 8 | Transfermovil — staging y producción | ☐ | ☐ | ☐ | |
| 9 | SMTP / Gmail — staging y producción | ☐ | ☐ | ☐ | |
| 10 | PostgreSQL `DB_PASSWORD` — staging y producción | ☐ | ☐ | ☐ | |
| 11 | Redis `REDIS_PASSWORD` — staging y producción | ☐ | ☐ | ☐ | |
| 12 | `OPENROUTER_API_KEY` y `SEED_USER_PASSWORD` si aplica | ☐ | ☐ | ☐ | |
| 13 | Secretos de CI/CD (`STAGING_*`, `PRODUCTION_*`, `SMOKE_*`, `SEMGREP_APP_TOKEN`) | ⚠️ parcial | ⚠️ parcial | ⚠️ parcial | 28/12/2026 — `SMOKE_EMAIL` y `SMOKE_PASSWORD` creados como repo secrets y usados por `Smoke E2E Remoto` (run `52410411562` en verde); `STAGING_*`, `PRODUCTION_*` y `SEMGREP_APP_TOKEN` pendientes |
| 14 | Limpiar el `.env` local (quitar línea suelta `U6TbRw=…` y dejar solo dev si se usa) | ✅ | ✅ | — | 24/12/2026 — línea suelta ya inexistente en el `.env` |
| 15 | Rotación local (dev): `JWT_SECRET`/`JWT_REFRESH_SECRET` + `DB_PASSWORD` + `REDIS_PASSWORD` + `SEED_USER_PASSWORD` (ver §4.1) | ✅ | ✅ | ✅ | 24/12/2026 / Alexis (asistido por Qwen Code) |

---

## 5. Criterios de cierre del ítem 0.1

El ítem 0.1 se puede marcar como ✅ en la evaluación cuando:

1. Todas las filas de la checklist están marcadas y con fecha.
2. Las credenciales anteriores han sido revocadas y fallan al usarse (Odoo API key, JWT tras la
   gracia, pasarelas de pago, SMTP, DB/Redis).
3. `yarn env:check:staging` y `yarn env:check:prod` pasan con los valores nuevos.
4. Los servicios arrancan y `/health` responde en cada entorno; el smoke E2E de staging (3.5) pasa
   si el entorno está disponible.
5. `git ls-files | findstr /R "\.env \.pem \.key"` sigue mostrando solo `.env.example` y no se
   ha versionado ningún valor nuevo.

Actualizar después `docs/operacion/EVALUACION_FASES_0_A_5_2026-12-22.md` (o la evaluación vigente)
marcando 0.1 como ✅.

---

## 6. Nota sobre el ítem 0.7 (remoto y protección de rama)

**Estado: ✅ cerrado (23/12/2026).** La rotación no depende del remoto, pero el CI sí.

- **Remoto:** `origin` = `https://github.com/alexis11825/spec-it-mono.git`; `main` y la rama de trabajo `004-web-user-dashboard` están publicadas. El repositorio es público, por lo que la branch protection clásica no exige plan de pago.
- **Branch protection en `main`:** activa con `strict: true` (la rama debe estar al día con `main`), `enforce_admins: true`, force-push deshabilitado y los 6 checks de CI obligatorios: `Dependency Audit`, `Lint`, `SAST Scan`, `Test`, `E2E Tests` y `Build` (PR con 0 aprobaciones obligatorias al ser proyecto de un solo mantenedor). Configurada vía API de GitHub el 23/12/2026.
- **Pipeline:** `.github/workflows/ci.yml` se ejecuta en cada `pull_request` a `main` y en `push` a `main`/`develop`; el PR #1 (`004-web-user-dashboard` → `main`) es el vehículo de integración.
- **Secrets de Actions:** los despliegues están protegidos por `deploy-gate`: si faltan `STAGING_*`/`PRODUCTION_*` o `SMOKE_*`, los jobs de deploy y smoke se saltan sin marcar el PR en rojo. Configurarlos sigue pendiente para staging/producción (ver sección 2).
