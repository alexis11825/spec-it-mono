import {
  claveDeOrden,
  firmaDeCompra,
  hashFirma,
  limpiarClaveOrden,
  rotarClaveOrden,
} from './order-idempotency';

describe('order-idempotency', () => {
  const compra = {
    userId: 1,
    currency: 'CUP',
    metodoPago: 'enzona_wallet',
    tipoEnvio: 'domicilio',
    puntoRecogidaId: null,
    shippingCost: 350,
    couponCode: null,
    items: [
      { productId: 2, quantity: 1 },
      { productId: 1, quantity: 2 },
    ],
  };

  beforeEach(() => localStorage.clear());

  it('hashFirma es estable para la misma cadena', () => {
    expect(hashFirma('abc')).toBe(hashFirma('abc'));
    expect(hashFirma('abc')).not.toBe(hashFirma('abd'));
  });

  it('la misma compra produce la misma clave', () => {
    const firma = firmaDeCompra(compra);

    expect(claveDeOrden(firma)).toBe(claveDeOrden(firma));
  });

  it('el orden de los items no cambia la firma', () => {
    const firma = firmaDeCompra(compra);
    const firmaInvertida = firmaDeCompra({ ...compra, items: [...compra.items].reverse() });

    expect(firmaInvertida).toBe(firma);
  });

  it('cambiar el carrito produce otra firma y otra clave', () => {
    const claveOriginal = claveDeOrden(firmaDeCompra(compra));
    const otra = claveDeOrden(
      firmaDeCompra({ ...compra, items: [{ productId: 1, quantity: 1 }] }),
    );

    expect(otra).not.toBe(claveOriginal);
  });

  it('el id de duplicación separa la compra de una compra nueva', () => {
    const normal = firmaDeCompra(compra);
    const duplicada = firmaDeCompra({ ...compra, duplicarId: 42 });

    expect(duplicada).not.toBe(normal);
  });

  it('rotarClaveOrden entrega una clave nueva y la deja guardada', () => {
    const firma = firmaDeCompra(compra);
    const original = claveDeOrden(firma);

    const rotada = rotarClaveOrden(firma);

    expect(rotada).not.toBe(original);
    // Un reintento posterior reutiliza la clave rotada (la firma no cambió).
    expect(claveDeOrden(firma)).toBe(rotada);
  });

  it('limpiarClaveOrden olvida la clave rotada y vuelve a la derivada de la firma', () => {
    const firma = firmaDeCompra(compra);
    const derivada = claveDeOrden(firma);
    const rotada = rotarClaveOrden(firma);
    expect(claveDeOrden(firma)).toBe(rotada);

    limpiarClaveOrden();

    expect(claveDeOrden(firma)).toBe(derivada);
  });
});
