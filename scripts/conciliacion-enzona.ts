/**
 * Conciliación EnZona ↔ orden: detecta discrepancias entre la tabla `payments`
 * (lo que la pasarela cobró y el backend registró) y `orders` (lo que se vendió).
 *
 * Categorías:
 *   1. pago_sin_orden           → cobro registrado cuya orden no existe.
 *   2. orden_pagada_sin_pago    → orden marcada pagada sin ningún pago completado.
 *   3. monto_discrepante        → pago completado por importe distinto al de la orden.
 *   4. pago_sin_referencia      → pago completado sin transaction_uuid de EnZona.
 *   5. orden_sin_estado_pagado  → pago completado pero la orden no avanzó a pagada.
 *
 * Uso:
 *   npx tsx scripts/conciliacion-enzona.ts
 *   npx tsx scripts/conciliacion-enzona.ts --json informe.json
 *   npx tsx scripts/conciliacion-enzona.ts --strict     # exit 1 si hay diferencias
 *   npx tsx scripts/conciliacion-enzona.ts --desde 2026-11-01
 *   npx tsx scripts/conciliacion-enzona.ts --dotenv .env.staging
 *
 * Pensado para ejecutarse por cron o a mano antes de cerrar el mes. Solo lee.
 */
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';

const TOLERANCIA_MONTO = 0.01;

interface FilaPago {
  id: number;
  order_id: number | null;
  amount: string;
  status: string;
  method: string | null;
  enzona_transaction_id: string | null;
  created_at: Date;
}

interface FilaOrden {
  id: number;
  status: string;
  total: string;
  currency: string;
  created_at: Date;
}

interface Informe {
  generadoEn: string;
  desde: string | null;
  pagoSinOrden: FilaPago[];
  ordenPagadaSinPago: FilaOrden[];
  montoDiscrepante: Array<{ pago: FilaPago; orden: FilaOrden; diferencia: number }>;
  pagoSinReferencia: FilaPago[];
  ordenSinEstadoPagado: Array<{ pago: FilaPago; orden: FilaOrden }>;
  totales: {
    pagosCompletados: number;
    ordenesPagadas: number;
    diferencias: number;
  };
}

function parsearArgumentos(argv: string[]): {
  json: string | null;
  strict: boolean;
  desde: string | null;
  envFile: string | null;
} {
  let json: string | null = null;
  let strict = false;
  let desde: string | null = null;
  let envFile: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') json = argv[++i] ?? null;
    else if (arg === '--strict') strict = true;
    else if (arg === '--desde') desde = argv[++i] ?? null;
    else if (arg === '--dotenv') envFile = argv[++i] ?? null;
    else if (arg === '--help' || arg === '-h') {
      console.log(
        'Uso: npx tsx scripts/conciliacion-enzona.ts [--desde YYYY-MM-DD] [--json salida.json] [--strict] [--dotenv .env]',
      );
      process.exit(0);
    }
  }

  if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde)) {
    console.error('--desde debe tener formato YYYY-MM-DD');
    process.exit(2);
  }

  return { json, strict, desde, envFile };
}

function cargarEntorno(envFile: string | null): void {
  if (!envFile) {
    dotenv.config();
    return;
  }
  if (!existsSync(envFile)) {
    console.error(`No existe el fichero de entorno: ${envFile}`);
    process.exit(1);
  }
  dotenv.config({ path: envFile });
}

async function main(): Promise<void> {
  const { json, strict, desde, envFile } = parsearArgumentos(process.argv.slice(2));
  cargarEntorno(envFile);

  if (!process.env.DB_PASSWORD) {
    console.error('DB_PASSWORD no está configurada (revisa .env)');
    process.exit(1);
  }

  const ds = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'ecommerce',
    schema: process.env.DB_SCHEMA || 'public',
    synchronize: false,
  });
  await ds.initialize();

  const params = desde ? [`${desde}T00:00:00`] : [];
  const filtroPagos = desde ? 'AND created_at >= $1' : '';
  const filtroOrdenes = desde ? 'WHERE created_at >= $1' : '';

  try {
    const pagosCompletados: FilaPago[] = await ds.query(
      `SELECT id, order_id, amount, status, method, enzona_transaction_id, created_at
         FROM payments
        WHERE status = 'completed' ${filtroPagos}
        ORDER BY created_at ASC`,
      params,
    );

    const ordenesPagadas: FilaOrden[] = await ds.query(
      `SELECT id, status, total, currency, created_at
         FROM orders
        WHERE status IN ('paid', 'shipped', 'delivered') ${filtroPagos}
        ORDER BY created_at ASC`,
      params,
    );

    const ordenesPorId = new Map<number, FilaOrden>();
    const todasLasOrdenes: FilaOrden[] = await ds.query(
      `SELECT id, status, total, currency, created_at FROM orders ${filtroOrdenes}`,
      params,
    );
    for (const orden of todasLasOrdenes) ordenesPorId.set(Number(orden.id), orden);

    const pagosPorOrden = new Map<number, FilaPago[]>();
    for (const pago of pagosCompletados) {
      if (pago.order_id == null) continue;
      const lista = pagosPorOrden.get(Number(pago.order_id)) ?? [];
      lista.push(pago);
      pagosPorOrden.set(Number(pago.order_id), lista);
    }

    const pagoSinOrden = pagosCompletados.filter(
      (pago) => pago.order_id == null || !ordenesPorId.has(Number(pago.order_id)),
    );

    const ordenPagadaSinPago = ordenesPagadas.filter(
      (orden) => !(pagosPorOrden.get(Number(orden.id))?.length ?? 0),
    );

    const montoDiscrepante: Array<{ pago: FilaPago; orden: FilaOrden; diferencia: number }> = [];
    for (const [orderId, pagos] of pagosPorOrden) {
      const orden = ordenesPorId.get(orderId);
      if (!orden) continue;
      const totalOrden = Number(orden.total);
      const cobrado = pagos.reduce((sum, pago) => sum + Number(pago.amount), 0);
      const diferencia = Math.round((cobrado - totalOrden) * 100) / 100;
      if (Math.abs(diferencia) > TOLERANCIA_MONTO) {
        montoDiscrepante.push({ pago: pagos[pagos.length - 1], orden, diferencia });
      }
    }

    const pagoSinReferencia = pagosCompletados.filter(
      (pago) => !pago.enzona_transaction_id,
    );

    const ESTADOS_PAGADOS = new Set(['paid', 'shipped', 'delivered', 'refunded']);
    const ordenSinEstadoPagado: Array<{ pago: FilaPago; orden: FilaOrden }> = [];
    for (const [orderId, pagos] of pagosPorOrden) {
      const orden = ordenesPorId.get(orderId);
      if (!orden) continue;
      if (!ESTADOS_PAGADOS.has(orden.status)) {
        ordenSinEstadoPagado.push({ pago: pagos[pagos.length - 1], orden });
      }
    }

    const totalDiferencias =
      pagoSinOrden.length +
      ordenPagadaSinPago.length +
      montoDiscrepante.length +
      pagoSinReferencia.length +
      ordenSinEstadoPagado.length;

    const informe: Informe = {
      generadoEn: new Date().toISOString(),
      desde,
      pagoSinOrden,
      ordenPagadaSinPago,
      montoDiscrepante,
      pagoSinReferencia,
      ordenSinEstadoPagado,
      totales: {
        pagosCompletados: pagosCompletados.length,
        ordenesPagadas: ordenesPagadas.length,
        diferencias: totalDiferencias,
      },
    };

    imprimir(informe);

    if (json) {
      const { writeFileSync } = await import('fs');
      writeFileSync(json, JSON.stringify(informe, null, 2), 'utf8');
      console.log(`\nInforme JSON escrito en ${json}`);
    }

    if (totalDiferencias > 0 && strict) {
      process.exitCode = 1;
    }
  } finally {
    await ds.destroy();
  }
}

function imprimir(informe: Informe): void {
  const { totales } = informe;
  console.log('\n═══ Conciliación EnZona ↔ orden ═══');
  console.log(`Generado: ${informe.generadoEn}`);
  console.log(`Desde: ${informe.desde ?? '(todo el histórico)'}`);
  console.log(`Pagos completados: ${totales.pagosCompletados}`);
  console.log(`Órdenes pagadas/enviadas/entregadas: ${totales.ordenesPagadas}`);
  console.log(`Diferencias totales: ${totales.diferencias}\n`);

  const seccion = (
    titulo: string,
    filas: Array<Record<string, unknown>>,
    vacio: string,
  ) => {
    console.log(`── ${titulo} (${filas.length})`);
    if (filas.length) console.table(filas);
    else console.log(`   ${vacio}`);
    console.log('');
  };

  seccion(
    'Pagos sin orden',
    informe.pagoSinOrden.map((p) => ({
      paymentId: p.id,
      orderId: p.order_id,
      monto: p.amount,
      tx: p.enzona_transaction_id,
      fecha: p.created_at,
    })),
    'Ninguno.',
  );

  seccion(
    'Órdenes pagadas sin pago completado',
    informe.ordenPagadaSinPago.map((o) => ({
      orderId: o.id,
      estado: o.status,
      total: o.total,
      moneda: o.currency,
      fecha: o.created_at,
    })),
    'Ninguna.',
  );

  seccion(
    'Montos discrepantes',
    informe.montoDiscrepante.map((d) => ({
      orderId: d.orden.id,
      totalOrden: d.orden.total,
      paymentId: d.pago.id,
      montoCobrado: d.pago.amount,
      diferencia: d.diferencia,
      tx: d.pago.enzona_transaction_id,
    })),
    'Ninguno.',
  );

  seccion(
    'Pagos completados sin referencia EnZona',
    informe.pagoSinReferencia.map((p) => ({
      paymentId: p.id,
      orderId: p.order_id,
      monto: p.amount,
      metodo: p.method,
      fecha: p.created_at,
    })),
    'Ninguno.',
  );

  seccion(
    'Pagos completados con orden en estado no pagado',
    informe.ordenSinEstadoPagado.map((d) => ({
      orderId: d.orden.id,
      estadoOrden: d.orden.status,
      paymentId: d.pago.id,
      monto: d.pago.amount,
      tx: d.pago.enzona_transaction_id,
    })),
    'Ninguno.',
  );
}

main().catch((err) => {
  console.error('Error en la conciliación:', err);
  process.exit(1);
});
