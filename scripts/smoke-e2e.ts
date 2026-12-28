/**
 * Smoke E2E de humo — Fase 3, ítem 3.5.
 *
 * Recorre el flujo de dinero completo contra un entorno desplegado (staging):
 *   catálogo → carrito (orden) → pago mock → webhook mock-complete →
 *   orden pagada → stock descontado
 *
 * Uso (un solo comando):
 *   SMOKE_BASE_URL=https://staging.ejemplo.com \
 *   SMOKE_EMAIL=admin@ejemplo.com \
 *   SMOKE_PASSWORD=... \
 *   yarn smoke:e2e
 *
 * Variables de entorno:
 *   SMOKE_BASE_URL    URL base del gateway, SIN /api/v1 (default http://localhost:3000)
 *   SMOKE_EMAIL       Email del usuario. Debe tener rol admin: el gateway exige
 *                     rol admin para POST /payments/mock-complete.
 *   SMOKE_PASSWORD    Contraseña del usuario
 *   SMOKE_PRODUCT_ID  Producto concreto a comprar (opcional; si falta se elige
 *                     uno con stock y precio > 0 del catálogo)
 *   SMOKE_TIMEOUT_MS  Espera máxima de las transiciones asíncronas (default 30000)
 *
 * El script requiere que el entorno esté en modo mock (ENZONA_MOCK=true), que
 * es como está configurado staging (ver .env.staging).
 *
 * Código de salida: 0 = todo el flujo OK; 1 = algún paso falló; 2 = faltan
 * variables de entorno.
 */

const BASE_URL = (process.env.SMOKE_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const API_URL = `${BASE_URL}/api/v1`;
const EMAIL = process.env.SMOKE_EMAIL;
const PASSWORD = process.env.SMOKE_PASSWORD;
const PRODUCT_ID_ENV = process.env.SMOKE_PRODUCT_ID ? Number(process.env.SMOKE_PRODUCT_ID) : undefined;
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 30000);
const POLL_MS = 1000;

// ── Gestión mínima de cookies (CSRF + sesión) ────────────────────────

const cookies = new Map<string, string>();

function captureCookies(res: Response): void {
  const anyHeaders = res.headers as unknown as { getSetCookie?: () => string[] };
  const list: string[] = typeof anyHeaders.getSetCookie === 'function'
    ? anyHeaders.getSetCookie()
    : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie') as string] : []);

  for (const raw of list) {
    const [pair] = raw.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) cookies.set(pair.slice(0, idx).trim(), pair.slice(idx + 1));
  }
}

function cookieHeader(): string {
  return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

interface RequestOptions {
  body?: unknown;
  auth?: boolean;
  csrf?: boolean;
  headers?: Record<string, string>;
}

interface ApiError extends Error {
  status?: number;
  body?: unknown;
}

async function request<T = unknown>(method: string, url: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers ?? {}) };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth) {
    const token = cookies.get('access_token');
    if (!token) throw new Error('No hay access_token en la sesión (¿login fallido?)');
    headers.Authorization = `Bearer ${token}`;
  }
  if (opts.csrf) {
    const csrf = cookies.get('csrf_token');
    if (!csrf) throw new Error('No hay cookie csrf_token (hace falta un GET previo)');
    headers['x-csrf-token'] = csrf;
  }
  if (cookies.size > 0) headers.Cookie = cookieHeader();

  // Un túnel o proxy puede cerrar una conexión keep-alive ociosa (fetch falla al
  // instante con «fetch failed»). Se reintenta la petición completa: las lecturas
  // son idempotentes y las escrituras llevan x-idempotency-key.
  let res: Response | null = null;
  let text = '';
  let lastErr: unknown;
  for (let intento = 0; intento < 3; intento++) {
    try {
      res = await fetch(url, {
        method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
      text = await res.text();
      break;
    } catch (err) {
      res = null;
      lastErr = err;
      if (intento < 2) await sleep(400 * (intento + 1));
    }
  }
  if (!res) throw lastErr;
  captureCookies(res);

  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    const rawMsg = obj?.message ?? obj?.error ?? text;
    const msg = Array.isArray(rawMsg) ? rawMsg.join('; ') : String(rawMsg);
    const err = new Error(`${method} ${url} → HTTP ${res.status}: ${msg}`) as ApiError;
    err.status = res.status;
    err.body = data;
    throw err;
  }

  return data as T;
}

// ── Helpers ──────────────────────────────────────────────────────────

function asArray(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) return value as Array<Record<string, unknown>>;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as Array<Record<string, unknown>>;
    if (Array.isArray(obj.items)) return obj.items as Array<Record<string, unknown>>;
  }
  return [];
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitFor<T>(
  descripcion: string,
  fn: () => Promise<T | null>,
  timeoutMs: number,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let ultimoError: unknown;
  while (Date.now() < deadline) {
    try {
      const valor = await fn();
      if (valor !== null && valor !== undefined) return valor;
    } catch (err) {
      ultimoError = err;
    }
    await sleep(POLL_MS);
  }
  const detalle = ultimoError instanceof Error ? ` (último error: ${ultimoError.message})` : '';
  throw new Error(`Timeout de ${timeoutMs} ms esperando: ${descripcion}${detalle}`);
}

// ── Pasos del flujo ──────────────────────────────────────────────────

interface PasoResultado {
  nombre: string;
  ok: boolean;
  detalle: string;
}

async function main(): Promise<void> {
  if (!EMAIL || !PASSWORD) {
    console.error('ERROR: faltan SMOKE_EMAIL y/o SMOKE_PASSWORD.');
    console.error('Uso: SMOKE_BASE_URL=https://staging.ejemplo.com SMOKE_EMAIL=admin@ejemplo.com SMOKE_PASSWORD=... yarn smoke:e2e');
    process.exit(2);
  }

  console.log(`Smoke E2E → ${API_URL}`);
  const resultados: PasoResultado[] = [];
  let orderId: number | null = null;

  async function paso<T>(nombre: string, fn: () => Promise<T>): Promise<T> {
    const inicio = Date.now();
    try {
      const valor = await fn();
      const ms = Date.now() - inicio;
      resultados.push({ nombre, ok: true, detalle: `${ms} ms` });
      console.log(`  ✓ ${nombre} (${ms} ms)`);
      return valor;
    } catch (err) {
      const ms = Date.now() - inicio;
      const mensaje = err instanceof Error ? err.message : String(err);
      resultados.push({ nombre, ok: false, detalle: mensaje });
      console.error(`  ✗ ${nombre} (${ms} ms)\n      ${mensaje}`);
      throw err;
    }
  }

  try {
    // 1. Salud del gateway + cookie CSRF (los GET la emiten)
    await paso('1. Gateway sano y cookie CSRF emitida', async () => {
      const health = await request<{ status?: string }>('GET', `${BASE_URL}/health`);
      if (health && typeof health === 'object' && health.status && health.status !== 'ok') {
        throw new Error(`/health respondió status="${health.status}"`);
      }
      if (!cookies.get('csrf_token')) {
        throw new Error('El gateway no emitió la cookie csrf_token');
      }
      return health;
    });

    // 2. Login (POST con CSRF) → cookie access_token + usuario
    const usuario = await paso('2. Login de usuario (admin)', async () => {
      const login = await request<{ usuario?: Record<string, unknown> }>('POST', `${API_URL}/auth/login`, {
        csrf: true,
        body: { email: EMAIL, password: PASSWORD },
      });
      if (!cookies.get('access_token')) {
        throw new Error('El login no devolvió la cookie access_token');
      }
      const u = login?.usuario;
      if (!u || !num(u.id)) {
        throw new Error('La respuesta del login no trae el usuario con id');
      }
      const rol = String(u.rol ?? '');
      if (rol !== 'admin') {
        throw new Error(`El usuario "${String(u.email ?? EMAIL)}" tiene rol "${rol}"; mock-complete exige rol admin`);
      }
      return u;
    });
    const userId = num(usuario.id);

    // 3. Catálogo → elegir producto con stock
    const producto = await paso('3. Catálogo: producto con stock disponible', async () => {
      const conStock = asArray(await request('GET', `${API_URL}/products/with-stock`, { auth: true }));
      if (conStock.length === 0) throw new Error('products/with-stock devolvió una lista vacía');

      const candidatos = conStock.filter(p => {
        const stock = num(p.stockDisponible);
        const precio = num(p.precio ?? p.price);
        return stock >= 1 && precio > 0;
      });
      if (candidatos.length === 0) throw new Error('No hay ningún producto con stock ≥ 1 y precio > 0');

      let elegido: Record<string, unknown> | undefined;
      if (PRODUCT_ID_ENV) {
        elegido = candidatos.find(p => num(p.id) === PRODUCT_ID_ENV);
        if (!elegido) {
          throw new Error(`El producto SMOKE_PRODUCT_ID=${PRODUCT_ID_ENV} no está disponible con stock`);
        }
      } else {
        elegido = candidatos[0];
      }

      const id = num(elegido.id);
      const precio = num(elegido.precio ?? elegido.price);
      const stockDisponible = num(elegido.stockDisponible);
      if (!id || !precio) throw new Error(`Producto inválido en el catálogo: ${JSON.stringify(elegido)}`);
      return { id, precio, stockDisponible, nombre: String(elegido.nombre ?? elegido.name ?? `#${id}`) };
    });

    // 4. Stock inicial en inventory-service (lectura directa, sin caché)
    const stockInicial = await paso(`4. Inventario inicial del producto ${producto.id} "${producto.nombre}"`, async () => {
      const inv = await request<Record<string, unknown> | null>('GET', `${API_URL}/inventory/${producto.id}`, { auth: true });
      if (!inv || typeof inv !== 'object') throw new Error('inventory-service no tiene registro para el producto');
      const stock = num(inv.stockDisponible);
      if (stock < 1) throw new Error(`stockDisponible=${stock}; se necesita al menos 1 para el smoke`);
      return stock;
    });
    console.log(`      stock inicial: ${stockInicial}`);

    // 5. Crear orden (carrito de 1 unidad, envío recogida para no requerir dirección)
    const orden = await paso('5. Crear orden (POST /orders)', async () => {
      const clave = `smoke-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
      const resp = await request<Record<string, unknown>>('POST', `${API_URL}/orders`, {
        auth: true,
        csrf: true,
        headers: { 'x-idempotency-key': clave },
        body: {
          userId,
          items: [{ productId: producto.id, quantity: 1, price: producto.precio }],
          currency: 'CUP',
          tipoEnvio: 'recogida',
        },
      });
      const id = num(resp?.id ?? (resp as Record<string, unknown>)?.orderId);
      if (!id) throw new Error(`La creación de la orden no devolvió id: ${JSON.stringify(resp)}`);
      orderId = id;

      // La saga confirma la orden (reserva de inventario) de forma asíncrona y solo
      // entonces acepta el pago: si se paga antes, payment.completed se pierde.
      const estadoConfirmado = await waitFor(
        `orden #${id} confirmada por la saga (reserva de inventario)`,
        async () => {
          const o = await request<Record<string, unknown>>('GET', `${API_URL}/orders/${id}`, { auth: true });
          const st = String(o?.status ?? '');
          if (['cancelled', 'canceled', 'failed', 'payment_failed'].includes(st)) {
            throw new Error(`La orden llegó a un estado de fallo antes de pagar: ${st}`);
          }
          return st === 'confirmed' || st === 'paid' ? st : null;
        },
        TIMEOUT_MS,
      );

      return { id, total: num(resp.total) || producto.precio, status: String(estadoConfirmado) };
    });
    console.log(`      orden #${orden.id} → status=${orden.status || '(sin status)'} total=${orden.total}`);

    // 6. Crear pago (EnZona mock)
    const pago = await paso('6. Crear pago (POST /payments/create)', async () => {
      const clavePago = `smoke-pay-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
      const resp = await request<Record<string, unknown>>('POST', `${API_URL}/payments/create`, {
        auth: true,
        csrf: true,
        headers: { 'x-idempotency-key': clavePago },
        body: {
          order_id: orden.id,
          amount: orden.total,
          currency: 'CUP',
          method: 'enzona',
          items: [{ productId: producto.id, quantity: 1, price: producto.precio }],
        },
      });
      const paymentId = num(resp?.paymentId);
      if (!paymentId) throw new Error(`La creación del pago no devolvió paymentId: ${JSON.stringify(resp)}`);
      return {
        paymentId,
        transactionId: resp.enzonaTransactionId != null ? String(resp.enzonaTransactionId) : `smoke_tx_${orden.id}`,
        status: String(resp.status ?? ''),
      };
    });
    console.log(`      pago #${pago.paymentId} tx=${pago.transactionId} status=${pago.status}`);

    // 7. Webhook simulado (modo mock) → el pago pasa a completed y se publica payment.completed
    await paso('7. Completar pago mock (POST /payments/mock-complete)', async () => {
      const resp = await request<Record<string, unknown>>('POST', `${API_URL}/payments/mock-complete`, {
        auth: true,
        csrf: true,
        body: {
          transactionId: pago.transactionId,
          orderId: orden.id,
          amount: orden.total,
          items: [{ productId: producto.id, quantity: 1 }],
        },
      });
      if (resp && resp.success === false) {
        throw new Error(`mock-complete respondió success=false: ${JSON.stringify(resp)}`);
      }
      return resp;
    });

    // 8. La saga (Redis Streams) debe llevar la orden de confirmed → paid
    await paso('8. Orden en estado "paid"', async () => {
      const estado = await waitFor(
        `orden #${orden.id} en estado paid`,
        async () => {
          const o = await request<Record<string, unknown>>('GET', `${API_URL}/orders/${orden.id}`, { auth: true });
          const status = String(o?.status ?? '');
          if (['cancelled', 'canceled', 'refunded', 'failed', 'payment_failed'].includes(status)) {
            throw new Error(`La orden llegó a un estado de fallo: ${status}`);
          }
          return status === 'paid' ? status : null;
        },
        TIMEOUT_MS,
      );
      return estado;
    });

    // 9. El evento payment.completed debe disparar la deducción de stock
    await paso('9. Stock descontado en inventory-service', async () => {
      const stockFinal = await waitFor(
        `stockDisponible < ${stockInicial} para el producto ${producto.id}`,
        async () => {
          const inv = await request<Record<string, unknown> | null>('GET', `${API_URL}/inventory/${producto.id}`, { auth: true });
          if (!inv) return null;
          const stock = num(inv.stockDisponible);
          return stock <= stockInicial - 1 ? stock : null;
        },
        TIMEOUT_MS,
      );
      console.log(`      stock inicial=${stockInicial} → final=${stockFinal}`);
      return stockFinal;
    });

    console.log('\nSmoke E2E OK: catálogo → orden → pago mock → orden pagada → stock descontado.');
  } catch (err) {
    console.error('\nSmoke E2E FALLÓ.');
    if (err instanceof Error) console.error(`  Causa: ${err.message}`);

    // Limpieza: si la orden quedó creada y no llegó a paid, intentar cancelarla
    if (orderId) {
      try {
        await request('POST', `${API_URL}/orders/${orderId}/cancel`, { auth: true, csrf: true });
        console.error(`  Limpieza: orden #${orderId} cancelada.`);
      } catch {
        console.error(`  Limpieza: no se pudo cancelar la orden #${orderId} (revísela manualmente).`);
      }
    }

    const fallidos = resultados.filter(r => !r.ok).length;
    console.error(`  Pasos: ${resultados.length - fallidos} OK, ${fallidos} fallidos.`);
    process.exitCode = 1;
    return;
  }

  process.exitCode = 0;
}

main().catch(err => {
  console.error('Error inesperado en el smoke E2E:', err);
  process.exitCode = 1;
});
