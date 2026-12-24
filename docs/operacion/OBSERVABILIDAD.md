# Observabilidad: despliegue y verificación

**Fecha:** 19 de diciembre de 2026 (actualizado el 22 de diciembre de 2026)
**Alcance:** Prometheus, Alertmanager, Grafana, métricas de SLO y pruebas de alerta.

---

## 1. Arquitectura

```
servicios (gateway + 5) ──/metrics──► Prometheus ──rules──► Alertmanager ──webhook──► notification-service
      │                                                                             POST /api/v1/alerts
      └──OTLP──► otel-collector ──► Prometheus (namespace ecommerce_)
                                     │
                                     └──► Grafana (datasource provisionado + dashboard SLO)
```

Ficheros:

| Fichero | Función |
|---|---|
| `prometheus.yml` | scrape de los 6 servicios, `rule_files` y bloque `alerting` → `alertmanager:9093` |
| `alert_rules.yml` | reglas de grabación SLO + alertas (ver §3) |
| `alertmanager-config.yml` | rutas por severidad + receptor `notification-service` |
| `grafana/provisioning/**` | datasource y carga automática de dashboards |
| `grafana/dashboards/ecommerce-slo.json` | dashboard con los 3 indicadores por servicio |

---

## 2. Despliegue

### 2.1 Staging / producción (docker compose)

```bash
docker compose --env-file .env.staging \
  -f docker-compose.yml -f docker-compose.staging.yml up -d
```

Montajes relevantes (ya incluidos en los overrides):

- Prometheus: `prometheus.yml` **y** `alert_rules.yml` en `/etc/prometheus/`.
  Sin el segundo, Prometheus arranca sin reglas (ni SLO ni alertas).
- Prometheus arranca con `--enable-feature=expand-external-labels` y
  `DEPLOYMENT_ENV` (`staging`/`production`); sin el flag el label
  `external_labels.environment` llega literal (`${DEPLOYMENT_ENV}`) a Alertmanager.
- Alertmanager: `command: --config.file=/etc/alertmanager/config.yml`
  (el nombre por defecto es `alertmanager.yml`; sin el flag no arranca).
- Alertmanager está en `ecommerce-network` para alcanzar `notification-service:3005`.
- Los `postgres-exporter` y `redis-exporter` de los compose son los targets de
  los jobs `postgres` y `redis` de `prometheus.yml` (staging y producción; en
  producción el de Redis recibe `REDIS_PASSWORD` porque Redis exige `requirepass`).
- `otel-collector` recibe OTLP y expone `/metrics` en `:8889`; `DEPLOYMENT_ENV`
  se inyecta en staging/producción (`expand-external-labels` es solo de Prometheus).
- Grafana: `grafana/provisioning` + `grafana/dashboards`.

### 2.2 Kubernetes

```bash
# 1) ConfigMaps desde los ficheros del repo (los Deployments los referencian):
kubectl create configmap prometheus-config -n ecommerce --from-file=prometheus.yml --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap prometheus-rules -n ecommerce --from-file=alert_rules.yml --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap alertmanager-config -n ecommerce --from-file=alertmanager-config.yml --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap otel-collector-config -n ecommerce --from-file=otel-collector-config.yaml --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap grafana-datasources -n ecommerce --from-file=grafana/provisioning/datasources/prometheus.yml --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap grafana-dashboard-provider -n ecommerce --from-file=grafana/provisioning/dashboards/dashboards.yml --dry-run=client -o yaml | kubectl apply -f -
kubectl create configmap grafana-dashboards -n ecommerce --from-file=grafana/dashboards/ecommerce-slo.json --dry-run=client -o yaml | kubectl apply -f -

# 2) Prometheus, Alertmanager, Grafana, otel-collector y exporters:
kubectl apply -f k8s/observability.yaml
kubectl rollout status deployment/prometheus deployment/alertmanager deployment/grafana \
  deployment/otel-collector deployment/postgres-exporter deployment/redis-exporter -n ecommerce
```

> En k8s el target de Alertmanager dentro de `prometheus.yml` (`alertmanager:9093`)
> resuelve por el Service `alertmanager` del namespace; el receptor webhook
> (`notification-service:3005`) también es un Service interno.
> `k8s/observability.yaml` incluye los Deployments y Services de
> `otel-collector`, `postgres-exporter` y `redis-exporter` (targets de los jobs
> `otel-collector`, `postgres` y `redis`); sin ellos esos targets quedan caídos
> y `ServiceDown` dispara en falso.

---

## 3. Catálogo de alertas

| Alerta | Severidad | Condición | Runbook |
|---|---|---|---|
| `ServiceDown` | critical | `up == 0` 1 min | `RUNBOOKS.md` |
| `HighErrorRate` / `CriticalErrorRate` | warning / critical | ratio 5xx > 5 % (5 min) / > 20 % (2 min) | — |
| `SlowResponses` / `VerySlowResponses` | warning / critical | p95 > 2 s / > 5 s | — |
| `HighMemoryUsage` | warning | RSS > 400 MB 5 min | — |
| `OutboxBacklog` | warning | pendientes > 20 durante 10 min | `RUNBOOK_DLQ_MENSAJES.md` |
| `OutboxStalled` | critical | pendientes > 0 durante 15 min | `RUNBOOK_DLQ_MENSAJES.md` |
| `OutboxDeadLettered` | critical | DLQ > 0 | `RUNBOOK_DLQ_MENSAJES.md` |
| `PostgresDown` / `RedisDown` | critical | `pg_up == 0` / `redis_up == 0` | `RUNBOOKS.md` |

---

## 4. Verificación de extremo a extremo (Fase 4.1)

### 4.1.1 Comprobar que las reglas están cargadas

```bash
yarn alert:verify
# ✔ Reglas cargadas: ecommerce_alerts, ecommerce_slo_recording
# ✔ Alertmanager activo: http://localhost:9093/api/v2/alerts
# ✔ Alertmanager responde (http://localhost:9093); alertas activas: 0
# ✔ Stack de alertas operativo.
```

Equivalente manual (contra el stack levantado):

```bash
curl -s localhost:9090/api/v1/rules | jq '.data.groups[].name'
# Debe listar: ecommerce_slo_recording y ecommerce_alerts

curl -s localhost:9090/api/v1/alertmanagers | jq '.data.activeAlertmanagers'
# Debe mostrar al menos un alertmanager activo
```

Validación estática previa al despliegue (los binarios vienen con Prometheus/Alertmanager):

```bash
promtool check config prometheus.yml
# SUCCESS: 1 rule files found; prometheus.yml is valid prometheus config file syntax
promtool check rules alert_rules.yml
# SUCCESS: 17 rules found
amtool check-config alertmanager-config.yml
# SUCCESS (sin avisos de matchers en sintaxis clásica)
```

### 4.1.2 Disparar una alerta real

La forma más fiable de provocar `ServiceDown` sin romper nada:

```bash
docker compose stop notification-service
# Esperar 1-2 min y consultar:
curl -s localhost:9090/api/v1/alerts | jq '.data.alerts[] | {name: .labels.alertname, state}'
docker compose start notification-service
```

Al volver a arrancar el servicio la alerta pasa a `resolved` y, como el receptor
tiene `send_resolved: true`, llega también el aviso `RESOLVED`.

### 4.1.3 Verificar que llega al canal correcto

```bash
# Logs del receptor (notification-service)
docker logs ecommerce-notification-service --since 10m | findstr alertmanager

# Y en Alertmanager:
curl -s localhost:9093/api/v2/alerts | jq '.[].labels.alertname'
```

Debe aparecer `[alertmanager] FIRING [critical] Servicio notification-service caído`.
Si `ALERT_EMAIL_TO` está definida, además se encola un email (visible en
`GET /api/v1/notifications`).

### 4.1.4 Prueba del canal sin tocar Prometheus

```bash
yarn alert:test
# → POST http://localhost:3005/api/v1/alerts  ← 200 {"received":1,"emails":0}
```

`emails: 0` es normal si `ALERT_EMAIL_TO` no está definida; la alerta queda
registrada en los logs como `[alertmanager] FIRING [warning] Alerta de prueba manual`.

### 4.1.5 Resultado de la verificación en vivo (22/12/2026)

Prueba ejecutada con Prometheus **2.55.1** y Alertmanager **0.27.0** (binarios
locales; en esa máquina no había Docker) usando los `alert_rules.yml` y
`alertmanager-config.yml` del repositorio (solo se cambiaron los hosts a
`127.0.0.1` y se añadió un target sintético caído + el servicio real
`notification-service`).

Evidencia observada:

- `promtool check config prometheus.yml` → `SUCCESS: 1 rule files found`;
  `promtool check rules alert_rules.yml` → `SUCCESS: 17 rules found`;
  `amtool check-config alertmanager-config.yml` → `SUCCESS` sin avisos.
- `/api/v1/rules` → grupos `ecommerce_slo_recording` (6) y `ecommerce_alerts`
  (11); `/api/v1/alertmanagers` → `http://127.0.0.1:9093/api/v2/alerts`.
- Targets: `gateway`, `notification-service`, `prometheus` y `alertmanager`
  `up`; target sintético `down`.
- `ServiceDown` disparada y recibida en Alertmanager con
  `severity=critical`, `job=synthetic-down` y `environment=local-live-test`
  (el label externo se expandió con `--enable-feature=expand-external-labels`).
- Logs de notification-service (receptor):
  `[alertmanager] FIRING [CRITICAL] Servicio notification-service caído …`,
  `[alertmanager] RESOLVED [CRITICAL] Servicio notification-service caído`
  y `[alertmanager] RESOLVED [CRITICAL] Servicio synthetic-down caído`.
- Contador `http_requests_total{method="POST",route="/api/v1/alerts",status_code="200"}`
  incrementado en 3 (una entrega `firing` y dos `resolved`).

Defectos corregidos para que la cadena funcione de verdad:

- `/metrics` quedaba bloqueado por `ServiceJwtGuard` (401) en los 6 servicios;
  Prometheus no podía scrapear y `up == 0` habría disparado `ServiceDown`
  constante. Ahora `/metrics` está exento del JWT (con test).
- `alert_rules.yml` usaba la etiqueta `channel` al agregar el Outbox, pero la
  métrica exporta `canal`; alineado con `SLO.md` y el dashboard.
- `alertmanager-config.yml`: matchers con comillas dobles (sintaxis actual)
  para evitar el parser clásico de respaldo.
- Compose staging/prod y k8s: `--enable-feature=expand-external-labels` y
  `DEPLOYMENT_ENV` en Prometheus; `postgres-exporter` y `redis-exporter`
  añadidos a `k8s/observability.yaml` (faltaban respecto a los compose).

---

## 5. Configuración del receptor (notification-service)

| Variable | Efecto |
|---|---|
| `ALERT_EMAIL_TO` | Si está definida, cada alerta `firing` encola un email a esa dirección |
| `ALERTMANAGER_WEBHOOK_TOKEN` | Si está definida, el endpoint exige `Authorization: Bearer <token>` |

Si se define el token, hay que descomentar el bloque `http_config.authorization`
de `alertmanager-config.yml` con el mismo valor.

El endpoint es público para el guard JWT (`@Public()`), porque Alertmanager no
tiene un JWT de usuario; la autenticación es el token compartido opcional.

---

## 6. SLO y dashboard

- Definición de SLO: [`SLO.md`](./SLO.md)
- Dashboard: `grafana/dashboards/ecommerce-slo.json` (fila repetida por servicio
  con latencia p95, tasa de error 5xx y cola del Outbox)
- Consulta rápida sin Grafana:
  `curl -s localhost:9090/api/v1/query?query=slo:http_latency_p95_5m | jq`

---

## 7. Limitaciones conocidas

- El gauge `outbox_pending_messages` solo existe en `order-service` (productor
  de eventos); en las demás filas del dashboard aparece vacío por diseño.
- Prometheus usa `latest` en los compose de staging/producción: fijar versión
  antes de congelar la infraestructura.
- Grafana en staging permitía `admin/admin` por defecto; ahora exige
  `GRAFANA_ADMIN_PASSWORD` (`:?`), igual que producción.