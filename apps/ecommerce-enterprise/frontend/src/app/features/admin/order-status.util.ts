export const ORDER_STATUS_KEYS: Record<string, string> = {
  draft: 'admin.order.status.draft',
  pending: 'admin.order.status.pending',
  confirmed: 'admin.order.status.confirmed',
  pending_verification: 'admin.order.status.pendingVerification',
  paid: 'admin.order.status.paid',
  shipped: 'admin.order.status.shipped',
  delivered: 'admin.order.status.delivered',
  cancelled: 'admin.order.status.cancelled',
  refunded: 'admin.order.status.refunded',
};

export const ORDER_STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  // Estado legacy: orden quedó atascada sin completar el pago.
  pending: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  pending_verification: 'bg-amber-100 text-amber-700',
  paid: 'bg-green-100 text-green-700',
  shipped: 'bg-purple-100 text-purple-700',
  delivered: 'bg-teal-100 text-teal-700',
  cancelled: 'bg-red-100 text-red-700',
  refunded: 'bg-orange-100 text-orange-700',
};

/**
 * Estados desde los que el admin puede reactivar/confirmar el pago de una
 * orden atascada. `pending` es un valor legacy que algunas órdenes antiguas
 * conservaron y no está en el mapa general de transiciones.
 */
export const ESTADOS_REACTIVABLES = ['cancelled', 'pending', 'pending_verification', 'confirmed'] as const;

export function puedeReactivar(estadoActual: string): boolean {
  return (ESTADOS_REACTIVABLES as readonly string[]).includes(estadoActual);
}

/**
 * Matriz de transiciones válidas del ciclo de vida de una orden.
 * Cada estado terminal (cancelled, refunded) no admite transiciones.
 */
export const ORDER_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  draft: ['confirmed', 'cancelled'],
  pending_verification: ['paid', 'cancelled'],
  confirmed: ['paid', 'shipped', 'cancelled'],
  paid: ['shipped', 'cancelled', 'refunded'],
  shipped: ['delivered', 'cancelled', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

export const ORDER_STATUSES = Object.keys(ORDER_STATUS_TRANSITIONS);

export function transicionesPermitidas(estadoActual: string): readonly string[] {
  return ORDER_STATUS_TRANSITIONS[estadoActual] ?? [];
}

export function puedeTransicionar(estadoActual: string, nuevoEstado: string): boolean {
  if (estadoActual === nuevoEstado) return false;
  return transicionesPermitidas(estadoActual).includes(nuevoEstado);
}

export function estadoEsTerminal(estadoActual: string): boolean {
  return transicionesPermitidas(estadoActual).length === 0;
}
