import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearPagoDto, PagoItemDto } from './crear-pago.dto';

describe('CrearPagoDto', () => {
  it('aplica @Transform sobre camelCase y prioriza el valor snake_case si coexisten', () => {
    const dto = plainToInstance(CrearPagoDto, {
      orderId: 7,
      order_id: 5,
      providerId: 8,
      provider_id: 3,
      senderPhone: '55512345',
      sender_phone: '55123456',
      amount: 10,
    });

    expect(dto.orderId).toBe(5);
    expect(dto.providerId).toBe(3);
    expect(dto.senderPhone).toBe('55123456');
  });

  it('respeta los campos camelCase cuando no viene la clave snake_case', () => {
    const dto = plainToInstance(CrearPagoDto, {
      orderId: 7,
      providerId: 8,
      senderPhone: '55512345',
      amount: 10,
    });

    expect(dto.orderId).toBe(7);
    expect(dto.providerId).toBe(8);
    expect(dto.senderPhone).toBe('55512345');
  });

  it('deja los campos opcionales sin definir si no se envían', () => {
    const dto = plainToInstance(CrearPagoDto, {});

    expect(dto.orderId).toBeUndefined();
    expect(dto.providerId).toBeUndefined();
    expect(dto.senderPhone).toBeUndefined();
  });

  it('valida un DTO completo válido', async () => {
    const dto = plainToInstance(CrearPagoDto, {
      orderId: 1,
      amount: 150,
      currency: 'CUP',
      method: 'enzona',
      user_id: 2,
      provider_id: 3,
      idempotencyKey: 'idem-1',
      metadata: { a: 1 },
      return_url: 'https://ok',
      cancel_url: 'https://ko',
      merchant_op_id: 'op-1',
      description: 'Compra',
      terminal_id: 'term-1',
      items: [{ productId: 1, quantity: 2, price: 75, name: 'P', description: 'D', tax: 1 }],
      discountAmount: 5,
      freeShipping: true,
    });

    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rechaza orderId y amount no positivos, moneda inválida y user_id no numérico', async () => {
    const dto = plainToInstance(CrearPagoDto, {
      orderId: 0,
      amount: 0,
      currency: 'EUR',
      user_id: 'no',
    });

    const errores = await validate(dto);
    const propiedades = errores.map((e) => e.property);
    expect(propiedades).toEqual(
      expect.arrayContaining(['orderId', 'amount', 'currency', 'user_id']),
    );
  });

  it('PagoItemDto exige los campos numéricos mínimos', async () => {
    const valido = plainToInstance(PagoItemDto, { productId: 1, quantity: 2, price: 10 });
    await expect(validate(valido)).resolves.toEqual([]);

    const invalido = plainToInstance(PagoItemDto, { productId: 'x', quantity: 1, price: 1 });
    expect((await validate(invalido)).length).toBeGreaterThan(0);
  });
});
