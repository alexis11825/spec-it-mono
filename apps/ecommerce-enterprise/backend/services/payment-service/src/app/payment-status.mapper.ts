import { PaymentStatus } from './payment.entity';

/**
 * Mapeo único de códigos de estado EnZona al estado interno del pago.
 * Compartido por creación (Wallet/QR), webhook, polling y verificación bajo demanda.
 */
export function mapEnzonaStatus(
  statusCode: number,
  statusDenom?: string,
): PaymentStatus | null {
  const den = (statusDenom ?? '').toLowerCase();
  const code = Number(statusCode);

  if (code === 1111 || den === 'accepted' || den === 'completed' || den === 'paid') return 'completed';
  if (code === 1112 || den === 'rejected' || den === 'failed') return 'failed';
  if (code === 1113 || den === 'pendiente' || den === 'pending') return 'pending';
  if (code === 1116 || den === 'confirmed') return 'pending_verification';
  if (code === 1120 || code === 1121 || den === 'processing') return 'pending_verification';
  if (code === 5001 || code === 900900 || code === 4065) return 'pending_verification';

  return null;
}

/** Igual que {@link mapEnzonaStatus} pero con `pending` como estado por defecto. */
export function mapEnzonaStatusOrDefault(
  statusCode: number,
  statusDenom?: string,
): PaymentStatus {
  return mapEnzonaStatus(statusCode, statusDenom) ?? 'pending';
}