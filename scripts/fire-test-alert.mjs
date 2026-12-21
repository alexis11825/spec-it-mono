#!/usr/bin/env node
/**
 * Dispara una alerta de prueba contra el receptor de Alertmanager
 * (notification-service: POST /api/v1/alerts) para verificar que el canal
 * funciona de extremo a extremo.
 *
 * Uso:
 *   node scripts/fire-test-alert.mjs
 *   ALERTS_URL=http://localhost:3005/api/v1/alerts node scripts/fire-test-alert.mjs
 *   ALERTMANAGER_WEBHOOK_TOKEN=xxx node scripts/fire-test-alert.mjs
 *
 * Requiere Node 18+ (fetch nativo). No necesita dependencias.
 */

const url = process.env.ALERTS_URL || 'http://localhost:3005/api/v1/alerts';
const token = process.env.ALERTMANAGER_WEBHOOK_TOKEN;

const payload = {
  version: '4',
  groupKey: '{}:{alertname="TestAlert"}',
  status: 'firing',
  receiver: 'notification-service',
  groupLabels: { alertname: 'TestAlert' },
  commonLabels: { alertname: 'TestAlert', severity: 'warning', job: 'manual-test' },
  commonAnnotations: {
    summary: 'Alerta de prueba manual',
    description: 'Verificación del canal Alertmanager → notification-service (Fase 4.1).',
  },
  externalURL: 'http://alertmanager:9093',
  alerts: [
    {
      status: 'firing',
      labels: {
        alertname: 'TestAlert',
        severity: 'warning',
        job: 'manual-test',
        environment: process.env.DEPLOYMENT_ENV || 'local',
      },
      annotations: {
        summary: 'Alerta de prueba manual',
        description:
          'Si ves este mensaje en los logs/email, el canal de alertas funciona. Puedes ignorarla.',
      },
      startsAt: new Date().toISOString(),
      endsAt: '0001-01-01T00:00:00Z',
      generatorURL: 'http://alertmanager:9093/#/alerts',
      fingerprint: 'manual-test-' + Date.now(),
    },
  ],
};

const headers = { 'Content-Type': 'application/json' };
if (token) headers.Authorization = `Bearer ${token}`;

console.log(`→ POST ${url}`);
try {
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const texto = await res.text();
  console.log(`← ${res.status} ${res.statusText}${texto ? ` — ${texto}` : ''}`);
  if (!res.ok) {
    console.error('La alerta NO fue aceptada. Revisa logs del notification-service.');
    process.exit(1);
  }
  console.log('✔ Alerta de prueba entregada. Revisa los logs del notification-service.');
} catch (error) {
  console.error(`✖ No se pudo conectar con ${url}: ${error.message}`);
  console.error('  ¿Está notification-service en marcha? (yarn dev / docker compose ps)');
  process.exit(1);
}