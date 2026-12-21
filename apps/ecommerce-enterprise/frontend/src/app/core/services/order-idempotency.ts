/**
 * Clave de idempotencia del alta de orden.
 *
 * Una recarga del checkout reenvía la misma compra: la firma (contenido del
 * carrito + envío + pago) es idéntica, así que se reutiliza la clave guardada y
 * el backend devuelve la orden existente en lugar de crear otra y su pago.
 * Si la compra cambia, la firma cambia y se usa una clave nueva.
 *
 * Helpers puros y sin dependencias para poder probarlos y reutilizarlos desde
 * el checkout, el flujo QR y la pantalla de éxito.
 */

const STORAGE_KEY = 'checkout_order_key';

interface ClaveGuardada {
  firma: string;
  clave: string;
}

export interface FirmaCompraInput {
  userId?: number | null;
  currency: string;
  metodoPago?: string | null;
  tipoEnvio?: string | null;
  puntoRecogidaId?: number | null;
  shippingCost?: number | null;
  couponCode?: string | null;
  /** Id de la orden duplicada (`?duplicar=`), para que no reutilice otra compra. */
  duplicarId?: string | number | null;
  items: Array<{ productId: number; quantity: number }>;
}

function leerGuardada(): ClaveGuardada | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.firma === 'string' && typeof parsed?.clave === 'string') {
      return { firma: parsed.firma, clave: parsed.clave };
    }
    return null;
  } catch {
    return null;
  }
}

function guardar(firma: string, clave: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ firma, clave }));
  } catch {
    // Sin storage (modo privado): la clave vive solo en memoria del request.
  }
}

/** Hash djb2 → base36: corto, estable y suficiente para identificar la compra. */
export function hashFirma(firma: string): string {
  let hash = 5381;
  for (let i = 0; i < firma.length; i++) {
    hash = ((hash << 5) + hash + firma.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/**
 * Firma determinista de la compra. No incluye precios: una variación de la
 * tasa de cambio no debe convertir el reintento en una compra distinta.
 */
export function firmaDeCompra(input: FirmaCompraInput): string {
  const items = input.items
    .map(i => `${i.productId}x${i.quantity}`)
    .sort()
    .join(',');
  return JSON.stringify([
    input.userId ?? null,
    input.currency,
    input.metodoPago ?? '',
    input.tipoEnvio ?? '',
    input.puntoRecogidaId ?? '',
    Number(input.shippingCost ?? 0).toFixed(2),
    input.couponCode ?? '',
    input.duplicarId ?? '',
    items,
  ]);
}

/** Clave estable para esa compra (reutiliza la guardada si la firma coincide). */
export function claveDeOrden(firma: string): string {
  const guardada = leerGuardada();
  if (guardada?.firma === firma) {
    return guardada.clave;
  }
  const clave = `ord_${hashFirma(firma)}`;
  guardar(firma, clave);
  return clave;
}

/**
 * Rota la clave de esa compra. Se usa cuando el backend responde
 * `ORDER_IDEMPOTENCY_STALE` (la clave apunta a una orden cancelada o
 * reembolsada): la nueva clave queda guardada para los reintentos.
 */
export function rotarClaveOrden(firma: string): string {
  const clave = `ord_${hashFirma(`${firma}:${Date.now()}`)}`;
  guardar(firma, clave);
  return clave;
}

/** Olvida la clave: la próxima compra (aunque sea idéntica) será una orden nueva. */
export function limpiarClaveOrden(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sin storage no hay nada que limpiar.
  }
}
