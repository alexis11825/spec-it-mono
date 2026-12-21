/**
 * Estados del ciclo de vida de un pago. Compartido por payment-service,
 * order-service y el gateway.
 */
export const PAYMENT_STATUSES = [
  'pending',
  'pending_verification',
  'completed',
  'failed',
  'refunded',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
