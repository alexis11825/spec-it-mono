/**
 * Reproceso manual de la Dead Letter Queue del Outbox.
 *
 * Uso:
 *   npx tsx scripts/outbox-dlq.ts                      # lista pendientes y DLQ
 *   npx tsx scripts/outbox-dlq.ts --id <uuid>           # reprocesa un mensaje
 *   npx tsx scripts/outbox-dlq.ts --all                 # reprocesa toda la DLQ
 *   npx tsx scripts/outbox-dlq.ts --all --dry-run       # simula sin publicar
 *   npx tsx scripts/outbox-dlq.ts --inventory           # lista la DLQ de inventario
 *   npx tsx scripts/outbox-dlq.ts --dotenv .env.staging
 *
 * Reprocesar = resetea el contador y vuelve a publicar el payload en el stream
 * de Redis del canal original. Si Redis no está disponible, el mensaje queda
 * reencolado (deadLettered=false) y el polling del servicio lo publicará solo.
 *
 * Usa SQL directo (sin entidades) para poder ejecutarse con tsx, que no emite
 * metadatos de decoradores. Requiere DB_* y REDIS_* en el entorno (.env).
 */
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';

interface MensajeOutbox {
  id: string;
  canal: string;
  payload: string;
  intentos: number;
  ultimoError: string | null;
  creadoEn: Date;
  deadLetteredEn: Date | null;
}

interface Opciones {
  listar: boolean;
  todos: boolean;
  inventario: boolean;
  dryRun: boolean;
  id: string | null;
  envFile: string | null;
}

function parsearArgumentos(argv: string[]): Opciones {
  const opciones: Opciones = {
    listar: true,
    todos: false,
    inventario: false,
    dryRun: false,
    id: null,
    envFile: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--id') {
      opciones.id = argv[++i] ?? null;
    } else if (arg === '--all') {
      opciones.todos = true;
    } else if (arg === '--inventory') {
      opciones.inventario = true;
    } else if (arg === '--dry-run') {
      opciones.dryRun = true;
    } else if (arg === '--dotenv') {
      opciones.envFile = argv[++i] ?? null;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Uso: npx tsx scripts/outbox-dlq.ts [--id <uuid> | --all] [--dry-run] [--inventory] [--dotenv .env]',
      );
      process.exit(0);
    }
  }
  if (opciones.id || opciones.todos) opciones.listar = false;
  return opciones;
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

function crearRedis(): Redis {
  const enableTls = process.env.REDIS_TLS === 'true';
  return new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    ...(enableTls
      ? { tls: { rejectUnauthorized: process.env.REDIS_REJECT_UNAUTHORIZED !== 'false' } }
      : {}),
    lazyConnect: true,
    maxRetriesPerRequest: 2,
  });
}

const COLUMNAS = `id, canal, payload, intentos, "ultimoError", "creadoEn", "deadLetteredEn"`;

async function main(): Promise<void> {
  const opciones = parsearArgumentos(process.argv.slice(2));
  cargarEntorno(opciones.envFile);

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

  try {
    if (opciones.inventario) {
      const filas: Array<Record<string, unknown>> = await ds.query(
        `SELECT id, tipo, origen, order_id, product_id, intentos, estado, created_at
           FROM dlq_mensaje
          WHERE estado = 'pendiente'
          ORDER BY created_at ASC`,
      );
      console.log(`\nDLQ de inventario (dlq_mensaje): ${filas.length} pendientes`);
      console.table(filas);
      return;
    }

    if (opciones.listar) {
      // Sin payload: en la lista solo interesa identificar el mensaje.
      const columnasListado = `id, canal, intentos, "ultimoError", "creadoEn", "deadLetteredEn", length(payload) AS "bytes"`;
      const pendientes: MensajeOutbox[] = await ds.query(
        `SELECT ${columnasListado} FROM outbox_mensaje
          WHERE NOT publicado AND NOT "deadLettered"
          ORDER BY "creadoEn" ASC`,
      );
      const muertos: MensajeOutbox[] = await ds.query(
        `SELECT ${columnasListado} FROM outbox_mensaje
          WHERE "deadLettered"
          ORDER BY "creadoEn" ASC`,
      );
      console.log(`\nOutbox pendientes: ${pendientes.length}`);
      console.table(pendientes);
      console.log(`\nOutbox en DLQ: ${muertos.length}`);
      console.table(muertos);
      if (!muertos.length) {
        console.log('No hay mensajes en la DLQ. Nada que reprocesar.');
      }
      return;
    }

    let mensajes: MensajeOutbox[] = [];
    if (opciones.todos) {
      mensajes = await ds.query(
        `SELECT ${COLUMNAS} FROM outbox_mensaje WHERE "deadLettered" ORDER BY "creadoEn" ASC`,
      );
    } else if (opciones.id) {
      mensajes = await ds.query(
        `SELECT ${COLUMNAS} FROM outbox_mensaje WHERE id = $1`,
        [opciones.id],
      );
    }

    if (!mensajes.length) {
      console.error(
        opciones.id
          ? `No existe el mensaje ${opciones.id}`
          : 'No hay mensajes en la DLQ para reprocesar (usa --all o --id)',
      );
      process.exitCode = 1;
      return;
    }

    const redis = crearRedis();
    let publicado = 0;
    let reencolado = 0;

    try {
      if (!opciones.dryRun) await redis.connect();

      for (const mensaje of mensajes) {
        if (opciones.dryRun) {
          console.log(`[dry-run] se publicaría ${mensaje.id} en ${mensaje.canal}`);
          continue;
        }

        // Se reencola primero: si el proceso muere, el polling del servicio lo
        // recupera. Nunca se pierde el mensaje por un fallo a mitad del script.
        await ds.query(
          `UPDATE outbox_mensaje
              SET "deadLettered" = false, "deadLetteredEn" = NULL, intentos = 0, "ultimoError" = NULL
            WHERE id = $1`,
          [mensaje.id],
        );

        try {
          const streamId = await redis.xadd(
            mensaje.canal,
            'MAXLEN',
            '~',
            10000,
            '*',
            'payload',
            mensaje.payload,
          );
          if (!streamId) throw new Error('xadd no devolvió id de stream');
          await ds.query(
            `UPDATE outbox_mensaje SET publicado = true, "publicadoEn" = NOW() WHERE id = $1`,
            [mensaje.id],
          );
          publicado++;
          console.log(`✔ ${mensaje.id} republicado en ${mensaje.canal} (stream ${streamId})`);
        } catch (err: any) {
          reencolado++;
          await ds.query(
            `UPDATE outbox_mensaje SET "ultimoError" = $2 WHERE id = $1`,
            [mensaje.id, `reproceso manual falló: ${err?.message ?? err}`],
          );
          console.warn(`↻ ${mensaje.id} reencolado; el polling lo reintentará`);
        }
      }
    } finally {
      try {
        await redis.quit();
      } catch {
        /* la conexión pudo no haberse abierto */
      }
    }

    if (!opciones.dryRun) {
      console.log(`\nReproceso: ${publicado} publicados, ${reencolado} reencolados.`);
    }

    const restantes = await ds.query(
      `SELECT count(*)::int AS n FROM outbox_mensaje WHERE "deadLettered" AND NOT publicado`,
    );
    console.log(`DLQ restante: ${restantes[0]?.n ?? 0}.`);
  } finally {
    await ds.destroy();
  }
}

main().catch((err) => {
  console.error('Error reprocesando la DLQ:', err);
  process.exit(1);
});
