# Service Level Objectives (SLO) — E-Commerce Enterprise

**Fecha:** 19 de diciembre de 2026
**Revisión:** Semestral o tras cambio de arquitectura

Los SLO definen los umbrales que separan el funcionamiento normal del degradado.
Se calculan con las reglas de grabación de `alert_rules.yml`, disparan alertas
con el mismo fichero y se visualizan en el dashboard de Grafana
`grafana/dashboards/ecommerce-slo.json`.

---

## 1. Indicadores HTTP por servicio

Las métricas base (`http_requests_total`, `http_request_duration_seconds_bucket`)
las expone cada servicio en `/metrics` vía `libs/observability`. Las reglas de
grabación las convierten en `slo:http_latency_p95_5m` y `slo:http_error_ratio5m`
por `job`.

| Servicio | SLO latencia p95 | SLO errores 5xx | Alertas |
|---|---|---|---|
| gateway | < 2 s | < 1 % | `SlowResponses` > 2 s · `VerySlowResponses` > 5 s · `HighErrorRate` > 5 % · `CriticalErrorRate` > 20 % |
| product-service | < 1 s | < 1 % | idem |
| order-service | < 2 s | < 1 % | idem |
| payment-service | < 3 s (pasarela externa) | < 2 % | idem |
| inventory-service | < 2 s | < 1 % | idem |
| notification-service | < 1 s | < 1 % | idem |

Queries de referencia:

```promql
slo:http_latency_p95_5m{job="gateway"}
slo:http_error_ratio5m{job="gateway"}
slo:http_requests_per_second5m
```

---

## 2. Cola del Outbox (order-service)

| Indicador | Query | Umbral | Alerta |
|---|---|---|---|
| Mensajes pendientes | `outbox_pending_messages{canal}` | > 20 durante 10 min | `OutboxBacklog` (warning) |
| Cola sin drenar | `outbox_pending_messages{canal}` | > 0 durante 15 min | `OutboxStalled` (critical) |
| Mensajes en DLQ | `outbox_dead_lettered_messages{canal}` | > 0 durante 1 min | `OutboxDeadLettered` (critical) |

Los gauges los actualiza `OutboxMetricsService` en order-service cada 15 s con
un `GROUP BY canal` sobre `outbox_mensaje`. Procedimiento de reproceso:
[`RUNBOOK_DLQ_MENSAJES.md`](./RUNBOOK_DLQ_MENSAJES.md).

---

## 3. Infraestructura

| Componente | Indicador | Umbral | Alertas |
|---|---|---|---|
| PostgreSQL | `pg_up` | == 0 durante 1 min | `PostgresDown` (critical) |
| Redis | `redis_up` | == 0 durante 1 min | `RedisDown` (critical) |
| Procesos | `ecommerce_process_resident_memory_bytes` | > 400 MB durante 5 min | `HighMemoryUsage` (warning) |
| Servicios | `up` | == 0 durante 1 min | `ServiceDown` (critical) |

---

## 4. Dashboard de Grafana

El dashboard se provisiona automáticamente (staging y producción) desde:

- `grafana/provisioning/datasources/prometheus.yml` → datasource `prometheus`
- `grafana/provisioning/dashboards/dashboards.yml` → carga `grafana/dashboards/*.json`
- `grafana/dashboards/ecommerce-slo.json` → dashboard **E-Commerce — SLO por servicio**

Contenido:

1. **Estado de servicios** — stat con `up` por servicio.
2. **Fila repetida por servicio** (variable `$servicio`) con los 3 indicadores:
   latencia p95, tasa de error 5xx (%) y cola del Outbox (pendientes + DLQ).
3. **Throughput** — peticiones por segundo y servicio.

La fila de Outbox solo tiene datos en `order-service` (es el productor de
eventos); en el resto de filas el panel aparece vacío por diseño.

Para verificar el panel sin Grafana: `curl -s localhost:9090/api/v1/query?query=slo:http_latency_p95_5m`.