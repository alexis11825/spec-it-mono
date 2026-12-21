import * as client from 'prom-client';

const register = new client.Registry();

client.collectDefaultMetrics({ register, prefix: 'ecommerce_' });

export const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [register],
});

export const httpRequestDurationSeconds = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [register],
});

/**
 * Cola del Outbox transaccional (tabla outbox_mensaje).
 * La alimenta cada servicio que usa OutboxModule mediante un polling corto;
 * Prometheus solo hace scrape del /metrics resultante.
 */
export const outboxPendingMessages = new client.Gauge({
  name: 'outbox_pending_messages',
  help: 'Mensajes pendientes de publicar en el outbox transaccional',
  labelNames: ['canal'] as const,
  registers: [register],
});

export const outboxDeadLetteredMessages = new client.Gauge({
  name: 'outbox_dead_lettered_messages',
  help: 'Mensajes en la Dead Letter Queue del outbox transaccional',
  labelNames: ['canal'] as const,
  registers: [register],
});

export { register };
