# Plan de Respuesta a Incidentes (PRI)

**E-Commerce Enterprise Platform** — Monorepo Nx (Angular 20 + NestJS 11 + Odoo 18 + EnZona/Transfermóvil)

| Metadato | Valor |
|---|---|
| ID del documento | `IRP-001` |
| Versión | 1.0 |
| Ubicación | `docs/operacion/INCIDENT_RESPONSE.md` |
| Documentos relacionados | [`SECURITY.md`](./SECURITY.md), `apps/ecommerce-enterprise/README.md`, `scripts/backup.sh`, `scripts/backup-local.sh` |
| Estado | Activo — Requiere aprobación de dirección |
| Próxima revisión | Semestral o tras cada incidente SEV1/SEV2 |

---

## 1. Objetivo y Alcance

### 1.1 Objetivo

Establecer el proceso formal para detectar, clasificar, contener, erradicar, recuperar y aprender de incidentes de seguridad y disponibilidad que afecten la plataforma, minimizando:

- Impacto financiero (transacciones EnZona/Transfermóvil, órdenes, fraude).
- Exposición de datos personales y de clientes (PCI DSS SAQ A).
- Tiempo de indisponibilidad (alineado al **RTO < 4h** y **RPO < 24h** ya definidos).
- Daño reputacional y incumplimientos regulatorios.

### 1.2 Alcance

| En el alcance | Fuera del alcance |
|---|---|
| API Gateway (puerto 3000) y los 5 microservicios (3001–3005) | Incidentes en Odoo administrados por terceros (coordinar con su equipo, aplicar comunicación externa) |
| Frontend Angular 20 + SSR (`server.ts`) | Incidentes físicos de infraestructura de red institucional (derivados al área correspondiente) |
| PostgreSQL 15, Redis 7, integración Odoo 18 (JSON-RPC) | Fraude puramente financiero sin componente técnico (derivar a área de riesgos) |
| Webhooks EnZona / Transfermóvil | |
| Infraestructura Docker, CI/CD (incl. pipeline SAST Semgrep) | |

### 1.3 Marco de referencia

- **NIST SP 800-61r2** (Computer Security Incident Handling Guide) — estructura del ciclo de vida.
- **PCI DSS 4.0** — requisitos de respuesta (Req. 10, 12.10) dado el tratamiento de pagos.
- **OWASP Incident Response** y controles ya implementados en el proyecto.
- Normativa local de seguridad informática aplicable a servicios digitales de pago.

---

## 2. Clasificación de Incidentes

### 2.1 Categorías (mapeadas a los activos del proyecto)

| Código | Categoría | Ejemplos en esta plataforma |
|---|---|---|
| CAT-AUTH | Autenticación / acceso | Bypass de JWT, robo de cookies httpOnly, fuerza bruta en `/auth/login`, evasión de MFA |
| CAT-PAY | Pagos y fraude | Webhook falsificado (`x-signature` inválida), duplicación de pagos, abuso de `idempotency_key`, fraude QR |
| CAT-DATA | Confidencialidad / integridad de datos | Exfiltración de `users`/`orders`/`payments`, SQL injection, breach de PostgreSQL |
| CAT-APP | Aplicación / frontend | XSS, violación de CSP, abuso de cupones, manipulación de `discountAmount` |
| CAT-AVAIL | Disponibilidad | DDoS, gateway caído, circuit breakers abiertos masivos, agotamiento de conexiones Redis/PG |
| CAT-INFRA | Infraestructura / cadena de suministro | Dependencia npm comprometida, contenedor comprometido, secretos filtrados en repo |
| CAT-OPS | Operacional (no malicioso) | Desincronización Odoo, crecimiento anómalo de DLQ, pérdida de mensajes en Redis Streams |

### 2.2 Niveles de severidad y tiempos de servicio (SLA)

| Severidad | Definición | Acuse de recibo | Actualización de estado | Objetivo de contención | Ejemplos |
|---|---|---|---|---|---|
| **SEV1** | Impacto crítico: datos de clientes expuestos, fraude masivo activo, plataforma totalmente caída | 15 min | Cada 30 min | 1 hora | Breach de PostgreSQL, `JWT_SECRET` comprometido, bypass de AdminGuard explotado |
| **SEV2** | Impacto alto: función crítica degradada, fraude aislado confirmado, vulnerabilidad explotable sin explotación confirmada | 30 min | Cada 2 h | 4 h | Webhook spoofing detectado, cuenta admin comprometida, error 5xx sostenido >10% |
| **SEV3** | Impacto medio: función secundaria afectada, indicadores de ataque sin éxito | 4 h | Diaria | 24 h | Picos de `RATE_LIMIT_EXCEEDED`, DLQ creciendo, CSP violations |
| **SEV4** | Impacto bajo: anomalías informativas, hallazgos de auditoría | 1 día hábil | Semanal | 5 días | Registro de auditoría inconsistente, dependencia vulnerable sin exploit público |

> **Regla de escalación automática:** todo incidente con datos de pago o datos personales involucrados se trata como **SEV1 mínimo** hasta que se demuestre lo contrario.

---

## 3. Equipo de Respuesta (CSIRT)

> Los nombres son placeholders; completar con el personal real y mantener actualizado en el Anexo A.

| Rol | Responsabilidades | Titular | Suplente |
|---|---|---|---|
| **Incident Commander (IC)** | Declarar incidente, asignar severidad, coordinar, decidir contención (incl. apagar servicios), aprobar comunicaciones | ⚠️ _asignar_ | ⚠️ _asignar_ |
| **Líder Técnico** | Diagnóstico, ejecución de playbooks, evidencia forense (logs JSON, `evento_auditoria`, DLQ) | ⚠️ _asignar_ | ⚠️ _asignar_ |
| **Responsable de Seguridad** | Validar clasificación, coordinar rotación de secretos, gestionar reporte PCI DSS y normativo | ⚠️ _asignar_ | ⚠️ _asignar_ |
| **Comunicaciones** | Notificación interna, a usuarios afectados, a EnZona/Transfermóvil, a dirección | ⚠️ _asignar_ | ⚠️ _asignar_ |
| **Responsable de Datos** | Evaluar alcance de exposición de datos personales (qué tablas, qué usuarios), coordinar notificación | ⚠️ _asignar_ | ⚠️ _asignar_ |
| **Scribe** | Documentar cronología en tiempo real, mantener el informe de incidente (Anexo C) | _rotativo_ | _rotativo_ |

**Principios de operación:**

1. **Nunca trabajar solo:** ningún playbook SEV1/SEV2 se ejecuta sin un segundo responding.
2. **Toda acción se registra** en el ticket/incidente con timestamp (UTC-5, hora local).
3. **Contener antes de investigar a fondo:** la evidencia se preserva, pero la contención tiene prioridad sobre el análisis en SEV1.
4. **Solo el IC puede declarar el cierre** del incidente.

---

## 4. Detección — Fuentes de señales del proyecto

El proyecto ya cuenta con instrumentación aprovechable. El CSIRT debe monitorear:

### 4.1 Eventos de seguridad SIEM (`JsonLoggerService.security()`)

Logs JSON estructurados con 11 tipos de eventos. Consulta base:

```bash
# Eventos de seguridad en el gateway (última hora)
docker logs <gateway-container> --since 1h | jq 'select(.event_type == "security")'
```

| Evento (ejemplos documentados) | Interpretación | Severidad sugerida |
|---|---|---|
| `AUTH_LOGIN_FAILED` (spike) | Fuerza bruta / credential stuffing → PB-02 | SEV3, SEV2 si >50/min por IP |
| `CSRF_REJECTED` | Intento de CSRF activo → PB-06 | SEV3 |
| `RATE_LIMIT_EXCEEDED` | Abuso / scraping / DDoS → PB-07 | SEV3, SEV2 si es sostenido multi-IP |
| `AUTH_MFA_REQUIRED` | Intento de login admin sin MFA → PB-03 | SEV3 |
| Firma de webhook inválida | Spoofing de pagos → PB-04 | SEV2 |
| patrón de `AUDIT` anómalo | Acceso admin fuera de horario, exportaciones masivas → PB-03/PB-05 | SEV2–SEV3 |

> **Acción de preparación:** completar la tabla anterior con los 11 tipos exactos del código fuente y automatizar alertas (ver §9.3).

### 4.2 Health checks

```bash
curl -fs http://localhost:3000/health || echo "LIVENESS FALLIDA"
curl -fs http://localhost:3000/health/readiness || echo "READINESS FALLIDA (verificar Redis, DB, Odoo)"
```

La readiness verifica Redis, PostgreSQL y Odoo — usarla como primera triangulación en incidentes CAT-AVAIL (PB-08).

### 4.3 Señales de arquitectura (DLQ, Circuit Breakers, Outbox)

| Señal | Dónde consultar | Indica |
|---|---|---|
| DLQ creciendo | `SELECT tipo, origen, COUNT(*) FROM dlq_mensaje WHERE estado != 'resuelto' GROUP BY 1,2;` | Fallos de integración Odoo/Notificaciones persistentes (PB-09) |
| Circuit breaker abierto (opossum) | Logs de payment/inventory-service | EnZona u Odoo caído o lento — distinguir falla externa vs. ataque |
| Outbox sin drenar | Tabla `outbox_mensaje` con mensajes pendientes antiguos | Degradación de Redis Streams o caída de consumidores (PB-09) |
| Reservas de stock huérfanas | `stock_reservation` con status≠consumado y orden antigua | Saga atascada, posible inconsistencia de inventario (PB-09) |
| `webhook_event` duplicados/pendientes | Tabla en payment-service | Replays o colas atascadas (PB-04) |

### 4.4 CI/CD y auditoría de código

- Resultados de **Semgrep** (job `sast`): un hallazgo crítico en `main` se trata como SEV2 preventivo.
- Cambios no autorizados en `main` (revisar historial de commits) → CAT-INFRA, PB-10.

---

## 5. Fases del proceso (NIST SP 800-61)

### 5.1 Preparación (continua)

Controles ya existentes que este plan aprovecha (no volver a construir):

- ✅ Rotación de JWT sin downtime (`JWT_SECRET_PREVIOUS` / `JWT_REFRESH_SECRET_PREVIOUS`)
- ✅ Revocación de tokens (`TokenBlacklistService`)
- ✅ MFA TOTP obligatorio para admins
- ✅ Rate limiting por userId/IP (`UserAwareThrottlerGuard`)
- ✅ Validación HMAC de webhooks + doble verificación con EnZona
- ✅ Backups automáticos cada 6h (`scripts/backup.sh`) + restore (`backup-local.sh --restore`)
- ✅ Idempotencia en pagos (`IdempotencyInterceptor`, `idempotency_key` unique)
- ✅ Auditoría global (`AuditInterceptor` → `evento_auditoria`)

Brechas a cerrar (ver §9.3): alertamiento centralizado, canal de comunicación dedicado, contactos con pasarelas, retención de logs, simulacros.

### 5.2 Detección y análisis

1. Confirmar la señal (falso positivo vs. incidente real) — consultar §4.
2. Determinar **categoría** (§2.1) y **severidad** (§2.2).
3. IC declara formalmente el incidente y abre el informe (Anexo C).
4. Identificar alcance: ¿qué servicios? ¿qué tablas? ¿cuántos usuarios/órdenes/pagos?

### 5.3 Contención, erradicación y recuperación

- Contención: ejecutar el playbook correspondiente (§6). Objetivos por severidad según §2.2.
- Erradicación: cerrar la causa raíz (parche, rotación, bloqueo, revert de commit).
- Recuperación: restaurar servicio normal, validar con **tests E2E** (`yarn nx e2e ecommerce-backend-e2e`) y health checks antes de declarar recuperación. Verificar integridad de datos con conciliación Odoo ↔ PostgreSQL cuando aplique.

### 5.4 Actividad post-incidente

- **Retrospectiva sin culpa (blameless)** dentro de 5 días hábiles para SEV1/SEV2.
- Informe final completo (Anexo C), incluye causa raíz y acciones correctivas con responsable y fecha.
- Actualizar este plan y los playbooks con las lecciones aprendidas.
- Si hubo exposición de datos de titulares de tarjetas o del entorno de pagos: evaluar obligación de notificación PCI DSS con el Responsable de Seguridad.

---

## 6. Playbooks por escenario

> Cada playbook indica: **Detección → Contención → Erradicación → Recuperación → Evidencia**. Los comandos son orientativos; adaptar rutas/contenedores al entorno real.

---

### PB-01 — Compromiso de secretos (`JWT_SECRET`, claves EnZona, credenciales BD)

**Severidad inicial: SEV1**

**Detección:** secretos filtrados en reposo/commit/pantalla, acceso no autorizado a variables de entorno, alerta de escaneo de repositorios.

**Contención (≤1h):**
```bash
# 1. Rotación de JWT sin downtime: el secret actual pasa a PREVIOUS
#    (mantiene sesiones legítimas durante el grace period y invalida las forjadas)
#    En variables de entorno:
JWT_SECRET=<NUEVO>            JWT_SECRET_PREVIOUS=<ANTERIOR>
JWT_REFRESH_SECRET=<NUEVO>    JWT_REFRESH_SECRET_PREVIOUS=<ANTERIOR>
# 2. Redeploy del gateway y servicios
# 3. Revocación agresiva de sesiones sospechosas
#    → TokenBlacklistService para tokens identificados como forjados
# 4. Rotar credenciales de PostgreSQL, Redis, Odoo y claves API de EnZona (con la pasarela)
```

**Erradicación:** identificar vía de fuga (git history, contenedor comprometido, acceso de insider); si fue commit, reescribir historia y auditar clonaciones; considerar el repo comprometido hasta confirmar.

**Recuperación:** monitorear `AUTH_LOGIN_FAILED` y patrones 401/403 durante 72h; verificar que no existan tokens emitidos con el secret viejo que no pasen por el grace period.

**Evidencia:** logs de autenticación 72h previas, `evento_auditoria` de acciones admin, diffs del repo.

---

### PB-02 — Fuerza bruta / credential stuffing en `/auth/login`

**Severidad inicial: SEV3 → SEV2 si supera mitigaciones**

**Detección:** spike de `AUTH_LOGIN_FAILED` por IP o userId; rate limiting (5 req/min en login) saturado de forma sostenida; múltiples cuentas con intentos fallidos simultáneos (patrón stuffing).

**Contención:**
```bash
# Identificar IPs dominantes
docker logs <gateway> --since 30m | jq 'select(.event=="AUTH_LOGIN_FAILED")' \
  | jq -s 'group_by(.ip) | map({ip: .[0].ip, n: length}) | sort_by(-.n) | .[0:10]'
# Bloquear en el reverse proxy / firewall perimetral
# Verificar que NO existan logins exitosos desde las mismas IPs tras la ráfaga:
#   → revisar evento_auditoria de login de esas IPs
```

**Erradicación:** mantener bloqueo; si las credenciales de alguna cuenta fueron adivinadas, forzar reset de contraseña y re-verificación de email.

**Recuperación:** ajustar límites si se detecta evasión (considerar bajar `@Throttle` de login temporalmente); revisar que las contraseñas cumplan `@IsStrongPassword` (ya implementado).

**Evidencia:** logs SIEM con IPs, timestamps, user-agents.

---

### PB-03 — Compromiso de cuenta admin

**Severidad inicial: SEV1 si hay acciones administrativas ejecutadas; SEV2 si es solo intento**

**Detección:** login admin desde IP/geografía inusual, `AUTH_MFA_REQUIRED` con acceso posterior, acciones en `evento_auditoria` fuera de horario (cambio de roles, CRUD masivo de productos/cupones, `mock-complete`).

**Contención:**
```bash
# 1. Revocar todas las sesiones del usuario comprometido (blacklist)
# 2. Desactivar la cuenta: UPDATE users SET activo = false WHERE id = <id>;
# 3. Auditar qué hizo:
SELECT * FROM evento_auditoria WHERE usuario_id = <id> ORDER BY created_at DESC;
# 4. Verificar cambios de rol otorgados (¿creó otro admin?) y revertirlos
# 5. Verificar uso de cupones creados/alterados (fraude): SELECT * FROM coupons WHERE created_at > <fecha_sospechosa>;
```

**Erradicación:** reset de contraseña, re-registro de MFA (el `totp_secret` debe regenerarse — posible dato robado), revisar el endpoint de acceso que explotó (¿algún guard con bypass? recordar V-01/V-04 ya corregidas — verificar que no haya regresiones).

**Recuperación:** revisar integridad de datos administrados (productos, precios, cupones, órdenes) contra Odoo.

**Evidencia:** `evento_auditoria` completo, logs de MFA, snapshots de BD de las tablas modificadas.

---

### PB-04 — Fraude en pagos / webhook falsificado (EnZona / Transfermóvil)

**Severidad inicial: SEV2 → SEV1 si hay transacciones fraudulentas confirmadas**

**Detección:** webhooks con `x-signature` inválida; pagos en `payment.completed` sin confirmación de doble verificación contra EnZona; `webhook_event` duplicados con payloads inconsistentes; discrepancia entre `payments` (PostgreSQL) y `payment.transaction` (Odoo).

**Contención:**
```bash
# 1. NO marcar órdenes como paid manualmente sin verificar contra EnZona
# 2. Listar pagos sin confirmación externa en ventana sospechosa:
SELECT id, order_id, status, enzona_transaction_id, created_at
FROM payments WHERE created_at > '<fecha>' ORDER BY created_at DESC;
# 3. Conciliar contra EnZona (consulta de estado real) para cada pago dudoso
# 4. Si el fraude es masivo: habilitar modo mock/mantenimiento de payments-service
#    (detener el listener de webhooks) y publicar aviso en el frontend
```

**Erradicación:** confirmar que la validación HMAC y el forwarding de `x-signature` (V-03 corregida) están activos en el pipeline real; validar la doble verificación EnZona antes de `payment.completed`; coordinar con EnZona/Transfermóvil la reversión de transacciones fraudulentas.

**Recuperación:** re-procesar webhooks legítimos descartados; verificar que el Outbox no emitió `payment.completed` falsos a otros servicios (revisar `outbox_mensaje` y compensar órdenes marcadas `paid` indebidamente → evento `ORDER_CANCELLED`).

**Evidencia:** payloads de webhooks crudos (con y sin firma válida), comparativas API EnZona vs BD.

---

### PB-05 — Exfiltración de datos / breach de PostgreSQL

**Severidad inicial: SEV1**

**Detección:** consultas SQL anómalas (exportaciones masivas), `SELECT *` sobre `users`/`orders`/`payments` desde cuentas no admin, acceso no autorizado al host de BD, datos de la plataforma circulando externamente.

**Contención:**
```bash
# 1. CORTAR el vector: aislar el servicio/host comprometido
docker stop <servicio-comprometido>
# 2. Rotar credenciales de BD (todos los servicios usan pooling TypeORM — redeploy con nuevas credenciales)
# 3. Revisar conexiones activas:
SELECT pid, usename, client_addr, state, query FROM pg_stat_activity;
# 4. NO apagar la BD antes de capturar el estado (§ Evidencia)
```

**Determinar alcance (Responsable de Datos):** qué tablas (`users`, `orders`, `payments`, `reviews`...), qué filas/rangos temporales, qué campos (¿emails? ¿direcciones? ¿no hay datos de tarjeta — SAQ A — pero sí PII de envío e identidad?).

**Erradicación:** cerrar la vulnerabilidad de origen (inyección — verificar TypeORM parametrizado; endpoint público mal protegido — revisar `@Public()`; credencial filtrada — PB-01).

**Recuperación:** verificar integridad (`pg_dump` más reciente limpio → comparar conteos/hashes); restaurar desde `scripts/backup-local.sh --restore` si hubo manipulación de datos.

**Obligatorio:** evaluar notificación a usuarios afectados y autoridades según normativa aplicable (Comunicaciones, §7) y reporte PCI DSS si aplica.

**Evidencia:** `pg_stat_activity`, logs de consultas, snapshots forenses del contenedor antes de destruir.

---

### PB-06 — XSS / ataque al frontend / violación de CSP

**Severidad inicial: SEV2**

**Detección:** picos de violaciones de CSP reportadas; payloads de script en campos de texto (reseñas, comentarios) almacenados; `CSRF_REJECTED` anómalo; usuarios reportando redirecciones o contenido inyectado.

**Contención:**
- Identificar el vector: revisar todo dato renderizado con `[innerHTML]` (debe pasar por `SafeHtmlPipe` — verificar que no haya rutas nuevas sin el pipe).
- Si es stored XSS en reseñas/productos: desactivar el contenido afectado (soft delete) y purgar payloads de BD.
- Verificar CSP con nonce activo en producción (sin `unsafe-inline`, sin `data:` en `img-src`).

**Erradicación:** parche del componente vulnerable + test E2E de regresión; revisar Semgrep para asegurar que la regla correspondiente existe.

**Recuperación:** evaluar si algún usuario inició sesión durante la ventana de explotación (las cookies son httpOnly + SameSite=Strict, pero el XSS puede actuar en contexto) → ante duda, forzar logout global vía blacklist y rotación de refresh tokens.

**Evidencia:** payloads capturados, logs CSP, user-agents afectados.

---

### PB-07 — DDoS / abuso de recursos

**Severidad inicial: SEV2 → SEV1 si degrada pagos**

**Detección:** saturación de `RATE_LIMIT_EXCEEDED` multi-IP; latencia del gateway por encima de SLA; agotamiento de pool de conexiones PostgreSQL/Redis; errores 502/504 del proxy SSR (`server.ts` timeout 30s).

**Contención:**
```bash
# Verificar distribución de tráfico
docker logs <gateway> --since 15m | jq -s 'group_by(.ip) | map({ip: .[0].ip, n: length}) | sort_by(-.n) | .[0:20]'
# Aplicar límites más estrictos temporalmente:
#   - Reducir AppThrottlerModule (actual: 3 req/s, 100 req/min)
#   - Bloqueo perimetral en reverse proxy
# Priorizar rutas críticas: /payments/* y /auth/* deben mantenerse disponibles
```

**Erradicación:** mitigación perimetral (proveedor de hosting/anti-DDoS), reglas de nginx.

**Recuperación:** retirar límites temporales gradualmente; documentar en capacity planning.

**Evidencia:** métricas de tráfico antes/durante/después, top IPs.

---

### PB-08 — Indisponibilidad de servicio crítico (gateway, payment, microservicios)

**Severidad inicial: SEV1 si cae gateway o payments; SEV2 si cae uno de los demás**

**Detección:** `/health` o `/health/readiness` fallando; circuit breakers abiertos sostenidos; errores 502/504 en cadena del gateway; `readiness` señalando Redis/DB/Odoo caído.

**Diagnóstico rápido (en orden de probabilidad):**

1. **Dependencia externa caída** (EnZona, Odoo): el circuit breaker ya protege — confirmar que el fallback funciona; comunicar degradación.
2. **PostgreSQL caído:** verificar contenedor, conexiones (`max_connections`), disco. Restaurar del último backup si es corrupción (RPO <24h — cuantificar pérdida con `outbox_mensaje` y `evento_auditoria`).
3. **Redis caído:** Streams detenidos → órdenes sin procesar; al recuperar, verificar consumo desde último offset y revisar DLQ.
4. **Falla del propio servicio:** revisar último deploy → `git revert` / rollback de imagen.

**Contención/Recuperación:**
```bash
docker compose ps                       # estado de contenedores
curl -fs http://localhost:3000/health/readiness
yarn nx e2e ecommerce-backend-e2e       # tras recuperar: validar flujos críticos
```

**Post-recuperación obligatoria:** conciliar órdenes/pagos creados durante la ventana (sagas atascadas → revisar `stock_reservation`, `outbox_mensaje`, `dlq_mensaje` → PB-09).

---

### PB-09 — Falla de integridad de datos (DLQ, Outbox, desincronización Odoo)

**Severidad inicial: SEV3 → SEV2 si afecta stock/pagos reales**

**Detección:** DLQ creciendo; `outbox_mensaje` con mensajes antiguos pendientes; discrepancia stock PostgreSQL vs `stock.quant` de Odoo; reservas huérfanas.

**Procedimiento:**
1. Clasificar mensajes DLQ por `tipo`/`origen`: reprocesar los recuperables (mecanismo de retry ya existe, máx. 5 intentos), descartar con registro los no procesables.
2. Reservas huérfanas: liberar stock (`payment.failed`/`order.cancelled` ya lo hace — evaluar ejecución manual de la liberación para las atascadas).
3. Desincronización con Odoo: forzar re-sync (cron cada 5 min ya corre; verificar `odoo_id` y constraints únicos) y conciliar órdenes pagadas → `sale.order` faltantes.
4. Causa raíz típica: Redis Streams con consumidores caídos o circuit breaker de Odoo abierto prolongadamente.

---

### PB-10 — Compromiso de cadena de suministro (dependencias npm / CI)

**Severidad inicial: SEV2**

**Detección:** advisory de dependencia comprometida (lockfile afectado), comportamiento anómalo post-`yarn install`, commit sospechoso en `main`, job de CI modificado sin revisión.

**Contención:**
```bash
git log --oneline -20                      # verificar commits recientes
git diff HEAD~1 -- .github/ .yarnrc.yml package.json   # cambios en CI/dependencias
yarn audit / npm audit                     # estado de dependencias
```
- Congelar deploys hasta diagnóstico. Si una dependencia crítica (express, axios, nestjs, typeorm) está comprometida: pin a versión segura, auditar artefactos desplegados durante la ventana.

**Erradicación/Recuperación:** revertir commit malicioso, rotar secretos disponibles en CI (pueden haber sido exfiltrados → PB-01), re-ejecutar Semgrep y suite E2E completa.

---

### PB-11 — Declaración de desastre (DR)

**Activación:** pérdida de datacenter, corrupción masiva de BD, ransomware.

1. IC declara DR (equivalente a SEV1 automático) — objetivos contractuales: **RTO < 4h, RPO < 24h**.
2. Restaurar en orden de dependencias: PostgreSQL 15 → Redis 7 → Odoo 18 → microservicios (3001–3005) → Gateway (3000) → Frontend/SSR.
```bash
./scripts/backup-local.sh --restore   # restauración desde host
yarn db:migrate                       # verificar estado de migraciones post-restore
yarn nx e2e ecommerce-backend-e2e     # validación funcional completa antes de abrir tráfico
```
3. Cuantificar pérdida (RPO real): transacciones entre último backup (cada 6h) y el incidente → conciliar con EnZona/Odoo para reprocessar pagos reales.
4. Comunicar a usuarios si hubo pérdida de órdenes/pagos.

---

## 7. Comunicaciones

### 7.1 Matriz de notificación

| Audiencia | SEV1 | SEV2 | SEV3/4 | Responsable |
|---|---|---|---|---|
| CSIRT interno | Inmediato (canal dedicado) | Inmediato | <4h | IC |
| Dirección del proyecto | <1h | <4h | En informe | IC |
| EnZona / Transfermóvil (soporte de pasarela) | <2h si afecta pagos | <12h si afecta pagos | — | Comunicaciones |
| Usuarios afectados (breach de datos) | Según obligación legal — evaluar con Responsable de Datos y Seguridad | — | — | Comunicaciones |
| Autoridades / regulador (si aplica) | Según normativa local y PCI DSS | — | — | Responsable de Seguridad |

### 7.2 Reglas

- **Solo el IC (o Comunicaciones con su aprobación) emite comunicados externos.**
- Nunca confirmar detalles técnicos explotables en comunicados a usuarios.
- Toda comunicación externa se archiva en el informe del incidente.
- Mantener mensajes: hechos confirmados, impacto, acción recomendada al usuario (p. ej., cambio de contraseña), compromiso de actualización.

---

## 8. Métricas del programa

| Métrica | Definición | Objetivo inicial |
|---|---|---|
| MTTD | Tiempo medio a la detección (evento → declaración) | < 30 min (SEV1/2) |
| MTTC | Tiempo medio a la contención | Según §2.2 |
| MTTR | Tiempo medio a la recuperación | < 4h (SEV1, alineado al RTO) |
| % incidentes con retrospectiva | SEV1/SEV2 con informe completo | 100% |
| % acciones correctivas cerradas | De retrospectives | > 90% en 30 días |
| Falsos positivos de alertas | Señales descartadas / total | Tendencia decreciente |

---

## 9. Runbooks operacionales por microservicio

> Referencia rápida para diagnosticar y recuperar cada componente. Incluye: puertos, tablas, dependencias, fallos comunes y comandos de diagnóstico.

### 9.1 API Gateway (puerto 3000)

| Atributo | Valor |
|---|---|
| Tablas propietarias | `users`, `revoked_tokens`, `evento_auditoria`, `outbox_mensaje` |
| Dependencias | PostgreSQL, Redis, todos los microservicios (proxy) |
| Variables críticas | `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `DB_PASSWORD` |
| Health check | `GET /health` (liveness), `GET /health/readiness` (Redis + DB + Odoo) |

**Fallos comunes:**

| Síntoma | Causa probable | Diagnóstico | Solución |
|---|---|---|---|
| 502/504 en `/api/v1/*` | Microservicio destino caído | `curl -fs http://localhost:30XX/health` | Reiniciar el servicio destino; verificar que `PRODUCT_SERVICE_URL`, etc. apunten al host/puerto correcto |
| 401 masivo | `JWT_SECRET` cambiado sin `JWT_SECRET_PREVIOUS` | Revisar logs: `AUTH_LOGIN_FAILURE` en spike | Agregar `JWT_SECRET_PREVIOUS=<viejo>` y redeploy |
| CORS reject | `CORS_ORIGINS` vacío o incorrecto | Error en browser: "blocked by CORS policy" | Verificar `CORS_ORIGINS` en `.env` (debe incluir el origen del frontend) |
| Proxy timeout | Microservicio lento o caído | Logs: `proxy timeout` en gateway | Verificar conectividad red; ajustar `proxyTimeout` en `http-proxy.service.ts` si es insuficiente |
| Rate limit excesivo | `UserAwareThrottlerGuard` demasiado agresivo | `RATE_LIMIT_EXCEEDED` en logs | Ajustar `AppThrottlerModule` o `@Throttle` específico |

```bash
# Diagnóstico rápido del gateway
curl -fs http://localhost:3000/health/readiness
docker logs <gateway-container> --since 30m | jq 'select(.nivel=="error")' 
# Verificar proxy a cada microservicio
for port in 3001 3002 3003 3004 3005; do echo -n "Port $port: "; curl -s -o /dev/null -w "%{http_code}" http://localhost:$port/health; echo; done
```

### 9.2 product-service (puerto 3001)

| Atributo | Valor |
|---|---|
| Tablas propietarias | `products`, `exchange_rates`, `resenas` |
| Dependencias | PostgreSQL, Redis (cache + Streams), Odoo (sync) |
| Variables críticas | `ODOO_URL`, `ODOO_DB`, `ODOO_USER`, `ODOO_API_KEY`, `DB_PASSWORD` |
| Cron | Odoo sync cada 5 min (`odoo-sync.service.ts`) |

**Fallos comunes:**

| Síntoma | Causa probable | Solución |
|---|---|---|
| Catálogo vacío o desactualizado | Odoo sync fallando | Verificar credenciales Odoo; revisar logs de `odoo-sync.service.ts`; forzar re-sync |
| Producto con stock=0 siempre | `location_id` filter incorrecto en Odoo | Verificar `ODOO_LOCATION_NAME` (default: `WH/Stock`); revisar `stock.quant` en Odoo |
| Imágenes rotas | Imagen data-URL truncada o `SafeUrlPipe` no aplicado | Verificar que Odoo retorna `image_1920`; confirmar `SafeUrlPipe` en templates |
| Error `EntityMetadataNotFoundError` | data-source registra entidades incorrectas | Verificar que `data-source.ts` solo importa entidades de product-service |

```bash
# Verificar sync con Odoo
curl -fs http://localhost:3001/health
# Forzar re-sync (reiniciar servicio para ejecutar cron)
docker restart <product-container>
# Verificar productos en BD
psql -c "SELECT id, nombre, odoo_id, stock, currency FROM products LIMIT 10;"
# Verificar tasas de cambio
psql -c "SELECT * FROM exchange_rates;"
```

### 9.3 order-service (puerto 3002)

| Atributo | Valor |
|---|---|
| Tablas propietarias | `orders`, `order_items`, `coupons`, `coupon_usages` |
| Dependencias | PostgreSQL, Redis (Streams pub/sub), Odoo (sale.order sync) |
| Patrones | CQRS + Saga + Outbox |

**Fallos comunes:**

| Síntoma | Causa probable | Solución |
|---|---|---|
| Órdenes atascadas en `draft` | Saga no recibe eventos (Redis Stream caído) | Verificar Redis Streams; revisar `order-event-listener.service.ts`; verificar consumer groups |
| Cupón no aplica | Backend inaccesible → frontend muestra "Servicio no disponible" | Verificar conectividad gateway→order-service; no aceptar cupones sin validación server-side |
| `order.paid` no publicado | Outbox no drena | Verificar `outbox_mensaje` pendientes; revisar conexión Redis |
| Error al crear `sale.order` en Odoo | `partner_id`/`provider_id` no resueltos | Verificar variables `ODOO_PARTNER_ID`, `ODOO_PROVIDER_ID` |

```bash
# Órdenes por estado
psql -c "SELECT status, COUNT(*) FROM orders GROUP BY status;"
# Cupones activos
psql -c "SELECT code, discount_percent, used_count, usage_limit, active FROM coupons WHERE active=true;"
# Outbox pendientes
psql -c "SELECT canal, COUNT(*) FROM outbox_mensaje WHERE publicado=false GROUP BY canal;"
# Reservas huérfanas (>1h sin consumir)
psql -c "SELECT order_id, product_id, quantity, status FROM stock_reservations WHERE status='reserved' AND created_at < now() - interval '1 hour';"
```

### 9.4 payment-service (puerto 3003)

| Atributo | Valor |
|---|---|
| Tablas propietarias | `payments`, `webhook_events` |
| Dependencias | PostgreSQL, Redis (Streams + idempotencia + cache), EnZona API, Transfermóvil API, Odoo |
| Circuit breakers | `EnzonaCrearPago`, `EnzonaCrearPagoQR`, `EnzonaObtenerEstado`, `EnzonaValidarFirma`, `OdooCreateRecord`, `OdooSearchRead`, `OdooUpdateRecord` |
| Variables críticas | `ENZONA_MERCHANT_UUID`, `ENZONA_API_KEY`, `ENZONA_SECRET`, `ENZONA_USERNAME`, `ENZONA_PASSWORD`, `ENZONA_ENV` |

**Fallos comunes:**

| Síntoma | Causa probable | Solución |
|---|---|---|
| Error 4082 "Formato incorrecto" EnZona | `merchant_op_id` ≠ 12 dígitos, montos como enteros, `#`/`-` en nombres | Ver §12 (Runbook EnZona) |
| Doble cobro | Webhook procesado dos veces | Verificar `UPDATE condicional` en webhook handler; revisar `webhook_events` con status=`duplicate` |
| QR no generado | EnZona QRAPI caída o circuit breaker abierto | Verificar `EnzonaCrearPagoQR` en logs; considerar fallback a `method: 'enzona'` (redirect) |
| `payment.transaction` no creada en Odoo | Falta `provider_id` o `payment_method_id` | Verificar `ODOO_PROVIDER_ID`, `ODOO_PAYMENT_METHOD_ID`; revisar logs de `OdooCreateRecord` |
| WebSocket no notifica al frontend | `PaymentsGateway` no conectado | Verificar que el frontend establece conexión WebSocket; revisar logs del gateway |

```bash
# Pagos por estado
psql -c "SELECT status, COUNT(*) FROM payments GROUP BY status;"
# Webhooks procesados vs duplicados
psql -c "SELECT status, COUNT(*) FROM webhook_events GROUP BY status;"
# Pagos sin confirmación en ventana sospechosa
psql -c "SELECT id, order_id, status, enzona_transaction_id, created_at FROM payments WHERE status='pending' AND created_at < now() - interval '30 minutes';"
# Verificar circuit breakers en logs
docker logs <payment-container> --since 1h | grep -i "circuit\|breaker\|fallback"
```

### 9.5 inventory-service (puerto 3004)

| Atributo | Valor |
|---|---|
| Tablas propietarias | `inventory_items`, `stock_reservations`, `dlq_mensaje` |
| Dependencias | PostgreSQL, Redis (Streams + dedup), Odoo (stock.quant + stock.picking) |
| Circuit breakers | Odoo + HTTP |

**Fallos comunes:**

| Síntoma | Causa probable | Solución |
|---|---|---|
| Stock no se reduce tras pago | `payment.completed` sin items o DLQ creciendo | Verificar que `payment.completed` incluye items; revisar `dlq_mensaje` |
| Deducción Odoo falla | `stock.picking` no valida (producto no almacenable, location incorrecta) | Verificar tipo de producto en Odoo (debe ser `product`, no `service`); verificar `location_dest_id` |
| Reservas huérfanas | `payment.failed` no procesado o Saga atascada | Ejecutar limpieza manual: liberar reservas con status=`reserved` >1h |
| Inconsistencia stock local vs Odoo | Sync cron no corre o filtra incorrectamente | Forzar re-sync; verificar `ODOO_LOCATION_NAME` |

```bash
# Estado del inventario
psql -c "SELECT product_id, stock_disponible, stock_reservado, stock_minimo FROM inventory_items ORDER BY stock_disponible LIMIT 20;"
# DLQ por tipo y origen
psql -c "SELECT tipo, origen, estado, COUNT(*) as total, MAX(intentos) as max_intentos FROM dlq_mensaje GROUP BY 1,2,3 ORDER BY total DESC;"
# Reservas huérfanas
psql -c "SELECT order_id, product_id, quantity, status, created_at FROM stock_reservations WHERE status='reserved' AND created_at < now() - interval '1 hour';"
# Liberar reservas huérfanas manualmente
psql -c "UPDATE stock_reservations SET status='released' WHERE status='reserved' AND created_at < now() - interval '2 hours';"
```

### 9.6 notification-service (puerto 3005)

| Atributo | Valor |
|---|---|
| Tablas propietarias | `notifications` |
| Dependencias | PostgreSQL, Redis (Streams), SMTP o Gmail API |
| Variables críticas | `SMTP_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, o `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` |

**Fallos comunes:**

| Síntoma | Causa probable | Solución |
|---|---|---|
| Emails no enviados | Credenciales SMTP/Gmail incorrectas; Redis RDB error bloquea XADD | Verificar `SMTP_PROVIDER`; verificar Redis (`stop-writes-on-bgsave-error no`); revisar DLQ de notificaciones |
| Gmail API 401 | Refresh token expirado | Regenerar refresh token; verificar `GMAIL_CLIENT_ID`/`SECRET` |
| SMTP 535 Auth | App Password incorrecta (Gmail) | Generar nueva App Password de 16 caracteres |
| Cola crece sin procesar | Cron cada 30s no ejecuta | Verificar que `@Cron` funciona (node-cron en Windows); revisar logs |

```bash
# Notificaciones por estado
psql -c "SELECT status, COUNT(*) FROM notifications GROUP BY status;"
# Notificaciones dead-lettered
psql -c "SELECT tipo, destinatario, status, intentos FROM notifications WHERE status='dead_lettered' ORDER BY created_at DESC LIMIT 20;"
# Reintentar notificaciones fallidas
psql -c "UPDATE notifications SET status='pending', intentos=0 WHERE status='failed' AND intentos < 5;"
```

### 9.7 Frontend (puerto 4200 / SSR :80)

| Atributo | Valor |
|---|---|
| Dependencias | API Gateway (proxy), SSR Express server |
| Variables críticas | `BACKEND_URL` (SSR en producción) |

**Fallos comunes:**

| Síntoma | Causa probable | Solución |
|---|---|---|
| SSR 502/504 | `BACKEND_URL` incorrecta o gateway caído | Verificar variable; revisar `server.ts` proxy config |
| Catálogo vacío en SSR | `BACKEND_URL` no alcanza product-service | Verificar proxy; revisar logs del Express server |
| Estilos rotos | Tailwind v4 no compila o `content` paths incorrectos | Verificar `@use "tailwindcss"` en `styles.scss`; revisar `tailwind.config.js` content paths |
| Auth loop infinito | Refresh token expirado + interceptor de error en bucle | Verificar `refreshPromiseEnVuelo`; revisar que el interceptor no reintenta infinitamente |

---

## 10. Mapeo de alertas Prometheus → Playbooks

> Conexión directa entre las alertas configuradas en `alert_rules.yml` y los playbooks de este documento.

| Alerta Prometheus | Condición | Playbook | Acción inmediata |
|---|---|---|---|
| `ServiceDown` | `up == 0` por 1 min | PB-08 | `docker compose ps` → reiniciar servicio caído → verificar `/health/readiness` |
| `HighErrorRate` | >5% 5xx en 5 min | PB-08 → diagnóstico por servicio (§9) | Identificar servicio con errores → revisar logs → aplicar runbook correspondiente |
| `HighMemoryUsage` | >400MB RSS en 5 min | PB-07 (si es por tráfico) o PB-08 | `docker stats` → reiniciar contenedor → investigar leak si recurrente |
| `SlowResponses` | P95 >2s en 5 min | PB-07 o PB-08 | Verificar BD/Redis/Odoo lentos → revisar pool de conexiones → escalar si es tráfico legítimo |

### Alertas operacionales adicionales recomendadas

| Alerta propuesta | Condición | Playbook | Justificación |
|---|---|---|---|
| `DLQGrowing` | `count(dlq_mensaje WHERE estado='pendiente') > 10` por 10 min | PB-09 | Degradación silenciosa de integraciones Odoo/notificaciones |
| `OutboxStale` | `count(outbox_mensaje WHERE publicado=false AND creadoEn < now()-30min) > 5` | PB-09 | Eventos de dominio no entregados — órdenes/pagos inconsistentes |
| `CircuitBreakerOpen` | Log pattern `circuit.*open` en payment/inventory | PB-08 | EnZona u Odoo inaccesibles — pagos/inventario degradados |
| `OrphanedReservations` | `count(stock_reservations WHERE status='reserved' AND created_at < now()-2h) > 0` | PB-09 | Stock reservado pero nunca consumido — inventario inconsistente |
| `PaymentStuckPending` | `count(payments WHERE status='pending' AND created_at < now()-30min) > 3` | PB-04 | Pagos sin confirmación — posible fraude o EnZona caído |
| `RedisWriteBlocked` | Log pattern `MISCONF` o `stop-writes-on-bgsave-error` | PB-08 | Redis rechaza writes — todos los eventos se pierden |

### Integración con Alertmanager

La configuración actual (`alertmanager-config.yml`) envía alertas al webhook del notification-service:

```yaml
receivers:
  - name: 'webhook'
    webhook_configs:
      - url: 'http://notification-service:3005/api/v1/alerts'
        send_resolved: true
```

**Acción:** verificar que el endpoint `/api/v1/alerts` existe en notification-service y que procesa las alertas correctamente (crear notificación in-app + email al equipo de operaciones).

---

## 11. Procedimientos de recuperación por infraestructura

### 11.1 PostgreSQL

**Diagnóstico:**
```bash
# Verificar que PostgreSQL está corriendo
docker compose ps postgres
# Conexiones activas
psql -c "SELECT count(*) FROM pg_stat_activity;"
# Conexiones por estado
psql -c "SELECT state, count(*) FROM pg_stat_activity GROUP BY state;"
# Verificar disco
docker exec <postgres-container> df -h /var/lib/postgresql/data
```

**Recuperación desde backup:**
```bash
# 1. Detener servicios que escriben en la BD
docker compose stop gateway product-service order-service payment-service inventory-service notification-service

# 2. Restaurar desde el backup más reciente
gunzip -c backups/$(ls backups/ | sort | tail -1)/postgres_*.sql.gz | \
  PGPASSWORD=$DB_PASSWORD psql -h localhost -U postgres -d ecommerce

# 3. Verificar migraciones
yarn db:migrate

# 4. Reiniciar servicios gradualmente (ver §14)
```

**Corrupción de datos (sin backup completo):**
```bash
# Verificar integridad
pg_checksums -c -D /var/lib/postgresql/data
# Si hay corrupción parcial: restaurar tabla específica desde backup
# Último recurso: drop + create + migrate + seed
yarn db:reset
```

### 11.2 Redis

**Diagnóstico:**
```bash
# Verificar que Redis responde
redis-cli -h localhost ping
# Verificar modo de escritura (RDB error)
redis-cli -h localhost INFO persistence | grep rdb_last
# Verificar consumer groups
redis-cli -h localhost XINFO GROUPS order-events
# Verificar mensajes pendientes sin consumir
redis-cli -h localhost XPENDING order-events order-service-group
```

**Problema: MISCONF Redis is configured to save RDB snapshots (Windows)**
```bash
# Solución temporal (permitir writes aunque BGSAVE falle)
redis-cli CONFIG SET stop-writes-on-bgsave-error no
# Solución permanente: iniciar Redis con config que apunte dir a carpeta con permisos
redis-server C:\Redis\redis.windows.conf
```

**Recuperación de Streams (mensajes pendientes):**
```bash
# Ver mensajes pendientes de un consumer group
redis-cli XPENDING order-events order-service-group - + 10
# Reclamar mensajes de consumidores inactivos (>5 min sin heartbeat)
redis-cli XAUTOCLAIM order-events order-service-group consumer-1 300000 0 COUNT 10
# Ver §13 para procedimiento completo
```

### 11.3 Odoo

**Diagnóstico:**
```bash
# Verificar que Odoo responde
curl -fs http://localhost:8069/web/login
# Verificar autenticación (smoke test)
yarn odoo:smoke
# Verificar stock.quant para un producto
yarn existe:al4
```

**Problemas comunes:**
- Producto tipo `service` → no tiene stock → cambiar a tipo `product` (`yarn odoo:storable`)
- `stock.quant` vacío → verificar `location_id` y que el producto tenga tipo almacenable
- JSON-RPC auth falla → verificar `ODOO_USER`/`ODOO_API_KEY`/`ODOO_DB`

**Restauración desde backup:**
```bash
# Restaurar via HTTP (requiere master password)
wget --post-data="master_pwd=${ODOO_MASTER_PWD}&name=odoo&backup_format=zip" \
  -O /tmp/odoo_restore.zip http://localhost:8069/web/database/restore
```

---

## 12. Runbook EnZona — Errores y troubleshooting

> La API de EnZona tiene validaciones estrictas y errores genéricos. Este runbook mapea todos los errores conocidos y sus soluciones.

### 12.1 Error 4082 — "Formato incorrecto en la estructura del pago"

Este es el error más frecuente y puede deberse a **cualquiera** de estas causas:

| # | Causa | Ejemplo | Solución |
|---|---|---|---|
| 1 | `merchant_op_id` no tiene exactamente 12 dígitos | `Date.now()` → 13 dígitos | Usar `crypto.randomInt(100000000, 999999999) * 1000 + (orderId % 1000)` |
| 2 | `merchant_op_id` reutilizado (incluyendo pagos cancelados) | Usar orderId directo | Generar ID aleatorio único con crypto |
| 3 | Caracteres `#` o `-` en nombres/descripciones de items | "Laptop #123" | Sanitizar: `.replace(/#/g, 'No.').replace(/-/g, ' ')` |
| 4 | Montos como enteros en vez de strings decimales | `"total": 201` | Usar `.toFixed(2)` → `"total": "201.00"` (string) |
| 5 | Shipping absurdo (items no suman el total) | Items: 100, shipping: 5000, total: 5100 | Escalar precios de items proporcionalmente |

### 12.2 Flujo de pago por QR

```
Frontend → POST /payments/create (method: enzona_qr)
         → EnZona QRAPI → qr_code URL
         → Frontend muestra QR (canvas) + countdown 10 min
         → Usuario escanea con app EnZona → paga
         → EnZona webhook → doble verificación → payment.completed
         → WebSocket + polling → redirect /checkout/success
```

**Troubleshooting QR:**

| Síntoma | Causa | Solución |
|---|---|---|
| QR no se genera | Circuit breaker `EnzonaCrearPagoQR` abierto | Verificar conectividad con EnZona; revisar credenciales |
| QR expirado (10 min) | Usuario no escaneó a tiempo | Botón "Generar nuevo QR" disponible automáticamente |
| Pago completado pero frontend no redirige | WebSocket desconectado y polling falla | Verificar `PaymentsGateway`; fallback: polling cada 5s |
| Webhook no llega | EnZona no puede alcanzar el endpoint | Verificar URL pública del webhook; verificar `ENZONA_ENV` (sandbox vs production) |

### 12.3 Sandbox vs Producción

| Variable | Sandbox | Producción |
|---|---|---|
| `ENZONA_ENV` | `sandbox` | `production` |
| `ENZONA_MOCK` | `true` (opcional) | `false` (obligatorio) |
| `mock-complete` endpoint | Disponible (solo admin) | **Bloqueado** — verifica `NODE_ENV=production` |
| Webhook URL | Debe ser accesible desde internet | Debe ser accesible desde internet con HTTPS |

> **Regla:** Nunca usar `ENZONA_MOCK=true` en producción. El `mock-complete` se bloquea automáticamente si `NODE_ENV=production`.

---

## 13. Recuperación de Redis Streams

> Procedimiento detallado para diagnosticar y reparar problemas con Redis Streams y consumer groups.

### 13.1 Arquitectura de Streams

Los microservicios usan Redis Streams con `XREADGROUP` para comunicación asíncrona:

| Stream | Productor | Consumer Group | Consumidores |
|---|---|---|---|
| `order-events` | order-service | `order-service-group`, `inventory-service-group`, `notification-service-group` | order-service, inventory-service, notification-service |
| `payment-events` | payment-service | `order-service-group`, `inventory-service-group` | order-service, inventory-service |
| `user-events` | gateway | `notification-service-group` | notification-service |

### 13.2 Mensajes pendientes (no consumidos)

```bash
# Listar consumer groups de un stream
redis-cli XINFO GROUPS order-events

# Ver mensajes pendientes de un consumer group
redis-cli XPENDING order-events inventory-service-group

# Detalle de mensajes pendientes (ID, consumer, tiempo idle)
redis-cli XPENDING order-events inventory-service-group - + 10

# Ver consumers activos en un grupo
redis-cli XINFO CONSUMERS order-events inventory-service-group
```

### 13.3 Reclamar mensajes de consumidores inactivos

Si un consumidor se cayó sin procesar mensajes, usar `XAUTOCLAIM` o `XCLAIM`:

```bash
# Auto-reclamar mensajes idle >5 min (300000 ms) del consumer "consumer-1"
redis-cli XAUTOCLAIM order-events inventory-service-group consumer-1 300000 0 COUNT 10

# XCLAIM manual (más control)
redis-cli XCLAIM order-events inventory-service-group new-consumer 300000 1672531200000-0
```

### 13.4 Consumer group no existe (NOGROUP)

Si aparece el error `NOGROUP No such key` o `consumer group doesn't exist`:

```bash
# Crear consumer group desde el inicio del stream
redis-cli XGROUP CREATE order-events inventory-service-group 0 MKSTREAM

# El RedisService ya auto-recrea consumer groups al detectar NOGROUP
# Si persiste, verificar que el nombre del stream y grupo coinciden con el código
```

### 13.5 Stream no existe

Si un stream no se creó (primer mensaje no publicado):

```bash
# Crear el stream vacío con MKSTREAM
redis-cli XGROUP CREATE order-events order-service-group 0 MKSTREAM
```

### 13.6 Re-procesar mensajes desde el inicio

Si se perdieron eventos y se necesita reprocesar desde el principio:

```bash
# 1. Eliminar el consumer group (¡cuidado! pierde el offset actual)
redis-cli XGROUP DESTROY order-events inventory-service-group

# 2. Recrear desde el inicio
redis-cli XGROUP CREATE order-events inventory-service-group 0 MKSTREAM

# 3. Reiniciar el servicio consumidor — comenzará desde el primer mensaje
```

> **Precaución:** Esto re-procesa TODOS los mensajes, incluyendo los ya procesados. Los servicios deben ser idempotentes (verificar `dedupKey`, `idempotency_key`, etc.).

---

## 14. Procedimientos de rollback y deployment

### 14.1 Rollback en Docker Compose

```bash
# 1. Ver imagen actual
docker compose images <service>

# 2. Listar tags disponibles en el registry
# (requiere acceso al registry)

# 3. Rollback a versión específica
docker compose pull <service>:<version-anterior>
docker compose up -d <service>

# 4. Si no hay imagen anterior disponible: revertir commit y reconstruir
git revert <commit-hash>
docker compose up -d --build <service>

# 5. Validar post-rollback
curl -fs http://localhost:3000/health/readiness
yarn nx e2e ecommerce-backend-e2e
```

### 14.2 Rollback en Kubernetes

```bash
# Ver historial de deployments
kubectl rollout history deployment/gateway -n ecommerce

# Rollback a la revisión anterior
kubectl rollout undo deployment/gateway -n ecommerce

# Rollback a revisión específica
kubectl rollout undo deployment/gateway -n ecommerce --to-revision=2

# Verificar estado del rollback
kubectl rollout status deployment/gateway -n ecommerce

# Ver pods
kubectl get pods -n ecommerce -l app=gateway
```

### 14.3 Deployment gradual (canary) en K8s

```bash
# Ajustar réplicas gradualmente
kubectl scale deployment/gateway --replicas=3 -n ecommerce

# Verificar que los nuevos pods pasan readiness
kubectl get pods -n ecommerce -l app=gateway -w

# Si hay errores: rollback inmediato
kubectl rollout undo deployment/gateway -n ecommerce
```

### 14.4 Recovery ordenado post-desastre

Orden de arranque (respetar dependencias):

```
1. PostgreSQL     → verificar con psql
2. Redis          → verificar con redis-cli ping
3. Odoo           → verificar con curl :8069
4. product-service:3001
5. order-service:3002
6. payment-service:3003
7. inventory-service:3004
8. notification-service:3005
9. gateway:3000   → verificar con /health/readiness
10. frontend:4200 → verificar con curl
```

```bash
# Levantar en orden (docker-compose)
docker compose up -d postgres redis odoo
sleep 10  # esperar a que BD y Redis estén listos
docker compose up -d product-service order-service payment-service inventory-service notification-service
sleep 15  # esperar a que microservicios se conecten
docker compose up -d gateway
sleep 10
docker compose up -d frontend

# Validación final
curl -fs http://localhost:3000/health/readiness
```

---

## 15. Rotación on-call y escalamiento

### 15.1 Niveles de escalamiento

| Nivel | Tiempo sin respuesta | Acción |
|---|---|---|
| L1 — Responder primario | 0–15 min | On-call recibe alerta → confirma recepción → inicia diagnóstico |
| L2 — Especialista de servicio | 15–30 min | Si L1 no puede resolver → escala al dueño del microservicio afectado |
| L3 — Incident Commander | 30 min (SEV1) / 2h (SEV2) | IC asume coordinación; convoca al CSIRT completo si es SEV1 |
| L4 — Dirección | 1h (SEV1) | IC notifica a dirección; decisión de comunicación externa |

### 15.2 Matriz deOwnership por servicio

| Servicio | Owner primario | Owner secundario | Escalar a |
|---|---|---|---|
| API Gateway | `[Nombre]` | `[Nombre]` | L3 (IC) |
| product-service | `[Nombre]` | `[Nombre]` | Owner Odoo |
| order-service | `[Nombre]` | `[Nombre]` | Owner PG + Redis |
| payment-service | `[Nombre]` | `[Nombre]` | Owner EnZona + Odoo |
| inventory-service | `[Nombre]` | `[Nombre]` | Owner Odoo |
| notification-service | `[Nombre]` | `[Nombre]` | Owner SMTP/Gmail |
| Frontend | `[Nombre]` | `[Nombre]` | Owner SSR + Gateway |
| PostgreSQL | `[Nombre]` | `[Nombre]` | DBA / Infra |
| Redis | `[Nombre]` | `[Nombre]` | Infra |
| Odoo | `[Nombre]` | `[Nombre]` | Admin Odoo / Terceros |

### 15.3 Rotación on-call

- **Periodo:** semanal rotativo entre miembros del CSIRT.
- **Handoff:** lunes 09:00, revisión de incidentes abiertos y pendientes.
- **Herramientas:** Alertmanager → notification-service → email + in-app.
- **Requisitos:** on-call debe tener acceso a servidor de producción (SSH + docker), BD (psql), Redis (redis-cli) y Odoo admin.

---

## 16. Anexos

### Anexo A — Contactos (completar y mantener)

> **Instrucciones:** Reemplazar cada celda vacía con los datos reales del equipo.
> Los contactos marcados con ⚠️ son **obligatorios** antes de entrar en producción.

| Contacto | Nombre | Teléfono | Email | Horario |
|---|---|---|---|---|
| Incident Commander ⚠️ | | | | 24/7 (on-call) |
| Líder Técnico ⚠️ | | | | 24/7 (on-call) |
| Responsable de Seguridad ⚠️ | | | | Lun-Vie 9-18, on-call SEV1 |
| Comunicaciones | | | | Lun-Vie 9-18 |
| Responsable de Datos | | | | Lun-Vie 9-18 |
| Scribe (rotativo) | _asignado al declarar incidente_ | | | Durante el incidente |
| Soporte EnZona ⚠️ | _solicitar a EnZona al contratar servicio_ | | soporte@enzona.net | Lun-Vie 9-17 (CST) |
| Soporte Transfermóvil / ETECSA ⚠️ | _solicitar a ETECSA al contratar servicio_ | | | Lun-Vie 9-17 |
| Administrador Odoo ⚠️ | | | | Lun-Vie 9-18 |
| Proveedor de hosting / anti-DDoS ⚠️ | | | | 24/7 (SLA contrato) |

**Canal de incidentes:** `#inc-<fecha>-<id>` (creado en la plataforma de mensajería del equipo al inicio de cada incidente).
**Canal permanente de seguridad:** `#seguridad-ops` — para monitoreo continuo y alertas de baja severidad.

> **Revisión de contactos:** Al inicio de cada simulacro (semestral) o tras cualquier cambio de personal.

### Anexo B — Quick reference (cheat sheet)

```bash
# SALUD
curl -fs http://localhost:3000/health/readiness

# LOGS DE SEGURIDAD (última hora)
docker logs <gateway> --since 1h | jq 'select(.event_type=="security")'

# AUDITORÍA DE UN USUARIO
psql -c "SELECT * FROM evento_auditoria WHERE usuario_id=<id> ORDER BY created_at DESC;"

# ESTADO DLQ
psql -c "SELECT tipo, origen, estado, COUNT(*) FROM dlq_mensaje GROUP BY 1,2,3;"

# OUTBOX PENDIENTE
psql -c "SELECT * FROM outbox_mensaje WHERE estado='pendiente' AND created_at < now() - interval '1 hour';"

# ROTACIÓN JWT (sin downtime): setear NUEVO secret y mover actual a *_PREVIOUS → redeploy

# REVOCAR SESIONES: TokenBlacklistService (tokens) + limpiar refresh tokens en Redis

# RESTAURAR BACKUP
./scripts/backup-local.sh --restore

# VALIDACIÓN POST-RECUPERACIÓN
yarn nx e2e ecommerce-backend-e2e
```

### Anexo C — Plantilla de Informe de Incidente

```markdown
# Informe de Incidente IR-<YYYYMMDD>-<NN>
- Severidad: SEV_  |  Categoría: CAT-__  |  Estado: Abierto/Contenido/Cerrado
- Declarado por: ____  Fecha/hora declaración: ____

## 1. Resumen ejecutivo (3–5 líneas, lenguaje no técnico)
## 2. Cronología (UTC-5)
| Hora | Evento | Actor |
## 3. Impacto
- Usuarios afectados: __  Órdenes/pagos afectados: __  Datos expuestos (tablas/campos): __
- Indisponibilidad: de __ a __ (duración: __)
## 4. Causa raíz
## 5. Acciones: [Contención] [Erradicación] [Recuperación]
## 6. Evidencia preservada (rutas, hashes, snapshots)
## 7. Comunicaciones emitidas (a quién, cuándo, texto)
## 8. Lecciones aprendidas y acciones correctivas
| Acción | Responsable | Fecha límite | Estado |
## 9. Aprobación de cierre (IC): firma/fecha
```

### Anexo D — Brechas de preparación detectadas (roadmap)

| # | Brecha | Acción recomendada | Prioridad |
|---|---|---|---|
| 1 | Eventos SIEM solo en logs de contenedor | Centralizar logs (Loki/ELK) con alertas sobre los 11 eventos de `JsonLoggerService.security()` | Alta |
| 2 | Sin alertamiento proactivo sobre DLQ/outbox/circuit breakers | Alertas métricas (Prometheus/Grafana) sobre `dlq_mensaje`, `outbox_mensaje`, estado opossum | Alta |
| 3 | Sin retención formal de logs | Definir retención ≥ 90 días para logs de seguridad y `evento_auditoria` (requisito PCI DSS Req. 10.7) | Alta |
| 4 | Contactos con pasarelas sin formalizar | Completar Anexo A; canal de soporte EnZona/Transfermóvil documentado | Media |
| 5 | Sin simulacros | Tabletop exercise semestral (PB-01, PB-04, PB-05 como escenarios) | Media |
| 6 | Sin canal de incidentes predefinido | Crear plantilla de canal + roles preasignados | Media |
| 7 | Restricciones de acceso a producción | Verificar acceso con MFA y registro a hosts de BD/Redis de producción | Media |

---

**Aprobación**

| Rol | Nombre | Firma | Fecha |
|---|---|---|---|
| Dirección del proyecto | | | |
| Responsable de Seguridad | | | |

---

¿Quieres que ajuste algo del plan? Por ejemplo: adaptar los tiempos de SLA a tu realidad operativa, desarrollar en más detalle un playbook específico (el de pagos es el más crítico para este sistema), o generar la versión en inglés para documentación bilingüe.