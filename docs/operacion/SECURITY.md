# Seguridad y Operaciones — Ecommerce Enterprise

## 1. PCI DSS — Tokenización de pagos

Este sistema **nunca** recibe, procesa ni almacena datos de tarjetahabiente (PAN, CVV, fecha de expiración).
La tokenización es gestionada completamente por las pasarelas de pago:

| Pasarela | Flujo de tokenización | SAQ aplicable |
|----------|-----------------------|---------------|
| **EnZona** | Backend crea intención de pago → gateway devuelve URL de redirect → usuario ingresa datos en página hosted → gateway envía webhook con `transactionId` | SAQ A |
| **Transfermovil** | Backend genera QR/pago móvil → usuario paga en la app Transfermovil → webhook con confirmación | SAQ A |

**Responsabilidades del backend:**
- Solo almacena referencias de transacción (`transactionId` del gateway).
- Verifica firma HMAC en webhooks (PCI DSS Req. 6.5, 8.6).
- Idempotencia en creación de pagos para evitar doble cobro.

## 2. MFA obligatorio para administradores (PCI DSS Req. 8.3)

El sistema requiere MFA (TOTP) para todas las cuentas con rol `admin`:
- Un admin sin MFA configurado no puede iniciar sesión (se devuelve error 401).
- Los usuarios normales (`customer`) pueden habilitar MFA opcionalmente.
- El secreto TOTP se almacena como base64 en la columna `totp_secret` de la tabla `users`.

## 3. Rotación de secrets JWT sin downtime

Se soporta rotación de `JWT_SECRET` y `JWT_REFRESH_SECRET` sin interrumpir sesiones activas:

### Procedimiento de rotación

1. **Preparar nueva clave:**
   ```bash
   # Generar nueva clave
   NEW_SECRET=$(openssl rand -base64 48)
   ```

2. **Configurar grace period:**
   ```env
   # Mover la clave actual a "previous"
   JWT_SECRET_PREVIOUS=<valor actual de JWT_SECRET>
   JWT_REFRESH_SECRET_PREVIOUS=<valor actual de JWT_REFRESH_SECRET>

   # Establecer la nueva clave
   JWT_SECRET=<nueva clave>
   JWT_REFRESH_SECRET=<nueva clave refresh>
   ```

3. **Reiniciar servicios.** Los tokens firmados con la clave anterior siguen siendo válidos.

4. **Después de 7 días** (expiración máxima del refresh token), remover las variables `*_PREVIOUS`.

### Variables de entorno soportadas

| Variable | Descripción |
|----------|-------------|
| `JWT_SECRET` | Clave activa para access tokens (requerida) |
| `JWT_SECRET_PREVIOUS` | Claves anteriores separadas por coma (opcional) |
| `JWT_REFRESH_SECRET` | Clave activa para refresh tokens (requerida) |
| `JWT_REFRESH_SECRET_PREVIOUS` | Claves anteriores de refresh separadas por coma (opcional) |

## 4. Eventos de seguridad y SIEM

`JsonLoggerService.security()` emite eventos estructurados en formato JSON a stdout/stderr.
Estos eventos se pueden recolectar con un agente de logs (Fluentd, Filebeat, Vector) y enviar a un SIEM.

### Eventos emitidos

| Evento | Descripción | Datos incluidos |
|--------|-------------|-----------------|
| `AUTH_LOGIN_SUCCESS` | Login exitoso | userId, email |
| `AUTH_LOGIN_FAILURE` | Login fallido | userId?, email |
| `AUTH_TOKEN_REVOKED` | Token revocado (logout) | tokenType |
| `AUTH_TOKEN_REFRESH` | Refresh token exitoso | — |
| `AUTH_MFA_REQUIRED` | Admin intentó login sin MFA | userId, email |
| `AUTH_MFA_FAILURE` | Código MFA incorrecto | userId |
| `CSRF_REJECTED` | Token CSRF inválido o ausente | ip, reason, path |
| `RATE_LIMIT_EXCEEDED` | Rate limit superado | userId?, ip, limit, ttl, path |
| `IDEMPOTENCY_CONFLICT` | Request idempotente duplicado | — |
| `PAYMENT_WEBHOOK_INVALID_SIGNATURE` | Webhook con firma HMAC inválida | — |
| `PRIVILEGE_ESCALATION_ATTEMPT` | Intento de escalada de privilegios | userId, details |

### Formato de log de seguridad

```json
{
  "timestamp": "2026-09-20T20:00:00.000Z",
  "nivel": "warn",
  "contexto": "SecurityAudit",
  "mensaje": "{\"security\":true,\"eventType\":\"AUTH_LOGIN_FAILURE\",\"email\":\"user@example.com\"}"
}
```

**Para producción:** configurar Fluentd/Filebeat para filtrar eventos con `"security":true` y enviarlos al SIEM dedicado.

## 5. Rate limiting por usuario

El `UserAwareThrottlerGuard` limita requests:
- **Usuarios autenticados:** por `userId` (previene abuso con IP rotativa).
- **Usuarios anónimos:** por IP (comportamiento estándar).

Límites globales: 3 req/s (short), 100 req/min (medium).
Endpoints sensibles tienen límites más estrictos configurados con `@Throttle`:
- Login: 5 req/min
- Register: 5 req/min
- Refresh: 10 req/min
- Resend verification: 3 req/min

## 6. SAST/DAST en CI/CD

| Herramienta | Tipo | Etapa | Propósito |
|-------------|------|-------|-----------|
| **Semgrep** | SAST | Post-audit | Detecta XSS, injection, JWT issues, OWASP Top 10 |
| **Trivy** | Container scan | Post-docker | CVEs en imágenes Docker, CRITICAL bloquea deploy |
| **yarn audit** | Dependency scan | Pre-lint | Vulnerabilidades en dependencias npm |

Para DAST en producción, se recomienda ejecutar OWASP ZAP contra el ambiente de staging post-deploy.

## 7. Backups y Disaster Recovery

### PostgreSQL

Los backups de PostgreSQL se gestionan a nivel de infraestructura:

```bash
# Backup diario (crontab en el servidor de BD)
pg_dump -h $DB_HOST -U $DB_USER -Fc ecommerce > /backups/ecommerce_$(date +%Y%m%d).dump

# Retención: 30 días diarios + 12 meses mensuales
find /backups -name "*.dump" -mtime +30 -not -name "*01.dump" -delete
```

**Restauración:**
```bash
pg_restore -h $DB_HOST -U $DB_USER -d ecommerce_restored /backups/ecommerce_20260920.dump
```

### Odoo

Odoo tiene su propio mecanismo de backup vía el módulo de base de datos (`/web/database/manager`).
Se recomienda backup diario del database manager de Odoo + snapshot del volumen de datos.

### Redis

Redis usa RDB snapshots. En producción, configurar:
```conf
save 900 1
save 300 10
save 60 10000
```

### Plan de recuperación

| RTO (Recovery Time Objective) | RPO (Recovery Point Objective) |
|-------------------------------|-------------------------------|
| < 4 horas                     | < 24 horas (último backup diario) |

### Procedimiento de failover

1. Desplegar nueva infraestructura desde IaC (Kubernetes manifests / docker-compose).
2. Restaurar PostgreSQL desde el último backup válido.
3. Restaurar Odoo desde el backup del database manager.
4. Verificar integridad con `pg_checksums` y smoke tests.
5. Actualizar DNS / load balancer para apuntar al nuevo entorno.

## 8. TLS y HTTPS en producción

### Arquitectura de terminación TLS

```
[Internet] → [Reverse Proxy / Load Balancer (TLS)] → [NestJS Backend (HTTP)] → [Microservicios (HTTP)]
                              ↓
                    [Frontend Nginx (HTTP interno)]
```

**TLS se termina en el reverse proxy / load balancer, NO en el backend Node.js.**

Esto es la práctica estándar porque:
- El backend corre en una red interna (Docker network / Kubernetes pod network).
- El reverse proxy maneja certificados, OCSP stapling y session tickets.
- El backend no necesita acceso a certificados privados.

### Verificación HSTS

El `SecurityHeadersMiddleware` ya establece `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` cuando `NODE_ENV=production`.

**Requisito:** El reverse proxy DEBE:
1. Redirigir HTTP → HTTPS (puerto 80 → 443).
2. Establecer el header `X-Forwarded-Proto: https`.
3. El backend confía en este header para determinar si la conexión es segura (requiere `app.set('trust proxy', 1)`).

### Configuración recomendada para Nginx como reverse proxy

```nginx
server {
    listen 443 ssl http2;
    server_name midominio.com;

    ssl_certificate /etc/ssl/certs/midominio.pem;
    ssl_certificate_key /etc/ssl/private/midominio.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;

    # HSTS ya lo envía el backend, pero doble refuerzo
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

    location /api/ {
        proxy_pass http://backend:3000/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://frontend:80/;
    }
}

server {
    listen 80;
    server_name midominio.com;
    return 301 https://$host$request_uri;
}
```
