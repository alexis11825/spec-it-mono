import { AsyncLocalStorage } from 'async_hooks';

/**
 * AsyncLocalStorage para propagar el correlation ID
 * a través de la cadena de llamadas asíncronas sin pasar
 * parámetros explícitamente.
 */
export const asyncLocalStorage = new AsyncLocalStorage<Map<string, string>>();
