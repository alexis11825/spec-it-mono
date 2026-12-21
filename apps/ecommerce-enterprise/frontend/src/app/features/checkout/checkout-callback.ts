/**
 * Lectura defensiva del callback de la pasarela (EnZona/Transfermovil).
 *
 * Tras el pago, la pasarela redirige el navegador a la URL de confirmación
 * (`return_url`) o de cancelación (`cancel_url`) adjuntando unos parámetros
 * con el resultado (código de estado, id de transacción, etc.).
 *
 * El nombre exacto de esos query params lo define la pasarela, por lo que se
 * prueban varios nombres comunes. IMPORTANTE: estos valores son solo una
 * pista de UX; el estado financiero definitivo lo decide siempre el backend
 * (webhook + GET status), nunca el query string de la URL.
 */

export interface CallbackEnzona {
  /** ID de la orden (parametro propio `orden` u otros nombres de pasarela). */
  orderId: number | null;
  /** ID de transacción que devuelve la pasarela. */
  transactionId: string | null;
  /** Código/estado que devuelve la pasarela (pista de UX, no fuente de verdad). */
  gatewayStatus: string | null;
}

/** Superficie mínima de lectura de query params (compatible con QueryParamMap). */
export interface QueryParamReader {
  get(name: string): string | null;
}

/**
 * Extrae los datos del callback de la pasarela de forma defensiva.
 * @param params Mapa de query params de la ruta (ej. `ActivatedRoute.snapshot.queryParamMap`).
 */
export function leerCallbackEnzona(params: QueryParamReader): CallbackEnzona {
  const first = (...keys: string[]): string | null => {
    for (const k of keys) {
      const v = params.get(k);
      if (v !== null && v !== undefined && v !== '') return v;
    }
    return null;
  };

  const rawOrderId = first('orden', 'order_id', 'orderId', 'order');
  const parsedOrderId = rawOrderId !== null ? Number(rawOrderId) : NaN;
  const orderId = Number.isFinite(parsedOrderId) && parsedOrderId > 0 ? parsedOrderId : null;

  return {
    orderId,
    transactionId: first('transaction_id', 'transactionId', 'id', 'transaction'),
    gatewayStatus: first('status', 'estado', 'response_code', 'status_code', 'resp'),
  };
}
