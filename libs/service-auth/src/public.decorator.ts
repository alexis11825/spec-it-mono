import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marca una ruta como pública (sin verificación JWT).
 * Uso: webhooks de pasarelas de pago, endpoints de health, catálogos públicos.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
