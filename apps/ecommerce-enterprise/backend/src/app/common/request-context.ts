import { AsyncLocalStorage } from 'async_hooks';

/**
 * Contexto de la petición HTTP entrante, disponible en cualquier punto
 * de la cadena de llamadas asíncronas sin pasar parámetros.
 *
 * Lo usa HttpProxyService para reenviar automáticamente al microservicio
 * los headers de autenticación y trazabilidad del cliente.
 */
export interface RequestContext {
  authorization?: string;
  correlationId?: string;
  idempotencyKey?: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContext>();

/**
 * Retorna el contexto de la petición actual (undefined fuera de un request HTTP).
 */
export function getRequestContext(): RequestContext | undefined {
  return requestContextStorage.getStore();
}
