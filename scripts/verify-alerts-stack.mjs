#!/usr/bin/env node
/**
 * Verifica que el stack de alertas está desplegado y conectado:
 *   1) Prometheus carga los grupos de reglas SLO y de alertas.
 *   2) Prometheus tiene al menos un Alertmanager activo.
 *   3) Alertmanager responde por su API v2.
 *
 * Es una comprobación de solo lectura; para disparar una alerta de prueba
 * úsese `yarn alert:test` (scripts/fire-test-alert.mjs).
 *
 * Uso:
 *   node scripts/verify-alerts-stack.mjs
 *   PROMETHEUS_URL=http://localhost:9090 ALERTMANAGER_URL=http://localhost:9093 node scripts/verify-alerts-stack.mjs
 */

const promUrl = (process.env.PROMETHEUS_URL || 'http://localhost:9090').replace(/\/$/, '');
const amUrl = (process.env.ALERTMANAGER_URL || 'http://localhost:9093').replace(/\/$/, '');
const GRUPOS_ESPERADOS = ['ecommerce_slo_recording', 'ecommerce_alerts'];

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.json();
}

async function main() {
  const fallos = [];

  try {
    const rules = await getJson(`${promUrl}/api/v1/rules`);
    const grupos = (rules.data?.groups ?? []).map((g) => g.name);
    for (const esperado of GRUPOS_ESPERADOS) {
      if (!grupos.includes(esperado)) {
        fallos.push(`Falta el grupo de reglas '${esperado}' en Prometheus (cargados: ${grupos.join(', ') || 'ninguno'})`);
      }
    }
    if (!fallos.length) console.log(`✔ Reglas cargadas: ${grupos.join(', ')}`);
  } catch (error) {
    fallos.push(`No se pudo consultar Prometheus (${promUrl}/api/v1/rules): ${error.message}`);
  }

  try {
    const am = await getJson(`${promUrl}/api/v1/alertmanagers`);
    const activos = am.data?.activeAlertmanagers ?? [];
    if (!activos.length) {
      fallos.push('Prometheus no tiene ningún Alertmanager activo (revisa el bloque alerting de prometheus.yml)');
    } else {
      console.log(`✔ Alertmanager activo: ${activos.map((a) => a.url).join(', ')}`);
    }
  } catch (error) {
    fallos.push(`No se pudo consultar los Alertmanagers activos: ${error.message}`);
  }

  try {
    const alertas = await getJson(`${amUrl}/api/v2/alerts`);
    console.log(`✔ Alertmanager responde (${amUrl}); alertas activas: ${Array.isArray(alertas) ? alertas.length : 0}`);
  } catch (error) {
    fallos.push(`No se pudo consultar Alertmanager (${amUrl}/api/v2/alerts): ${error.message}`);
  }

  if (fallos.length) {
    for (const fallo of fallos) console.error(`✖ ${fallo}`);
    process.exit(1);
  }
  console.log('✔ Stack de alertas operativo.');
}

main().catch((error) => {
  console.error(`✖ Error inesperado: ${error.message}`);
  process.exit(1);
});
