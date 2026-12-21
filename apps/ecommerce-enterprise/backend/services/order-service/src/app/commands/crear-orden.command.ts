/**
 * Comando para crear una nueva orden.
 */
export class CrearOrdenCommand {
  constructor(
    public readonly items: { productId: number; quantity: number; price: number }[],
    public readonly userId: number,
    public readonly direccionEnvio?: Record<string, any>,
    public readonly metodoPago?: string,
    public readonly notas?: string,
    public readonly currency?: string,
    public readonly couponCode?: string,
    public readonly discountPercent?: number,
    public readonly discountAmount?: number,
    public readonly freeShipping?: boolean,
    public readonly tipoEnvio?: string,
    public readonly puntoRecogidaId?: number,
    public readonly shippingCost?: number,
    /** Clave de idempotencia del header `x-idempotency-key` (obligatoria). */
    public readonly idempotencyKey?: string,
  ) {}
}
