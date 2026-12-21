/**
 * Estados de una orden. Única fuente de verdad para gateway,
 * microservicios y frontend.
 */
export const ORDER_STATUSES = [
  'draft',
  'confirmed',
  'pending_verification',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
  // Valor legacy: órdenes antiguas que no pasaron por la saga de pago.
  'pending',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Estados que un operador puede fijar manualmente vía
 * `PATCH /orders/:id/status`. Es un subconjunto de `OrderStatus`:
 * `refunded` y `pending` solo los aplican la saga y la conciliación.
 */
export enum EstadoOrden {
  DRAFT = 'draft',
  CONFIRMED = 'confirmed',
  PENDING_VERIFICATION = 'pending_verification',
  PAID = 'paid',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

export const ESTADOS_ORDEN_ACTUALIZABLES: readonly OrderStatus[] = Object.values(EstadoOrden);
