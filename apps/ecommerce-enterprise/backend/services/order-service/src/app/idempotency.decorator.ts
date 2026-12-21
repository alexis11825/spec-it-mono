import { SetMetadata } from '@nestjs/common';

/** Metadata que marca un handler como parte de la allowlist de idempotencia. */
export const IDEMPOTENCIA_REQUERIDA = 'idempotencia:requerida';

/**
 * Exige el header `x-idempotency-key` en el endpoint: sin clave el interceptor
 * responde 400 y, si Redis no está disponible, 503 (fail-closed).
 *
 * Solo se aplica a rutas de dinero (crear pago, crear orden). Webhooks y
 * endpoints internos quedan fuera de la allowlist a propósito.
 */
export const RequiereIdempotencia = () => SetMetadata(IDEMPOTENCIA_REQUERIDA, true);
