import { plainToInstance } from 'class-transformer';
import { mapEnzonaWebhookToDto, WebhookPagoDto } from './webhook-pago.dto';

describe('WebhookPagoDto y mapEnzonaWebhookToDto', () => {
  it('mapea un webhook completo snake_case al DTO camelCase', () => {
    const raw = {
      transaction_id: 'tx-1',
      status: 'completed',
      order_id: 101,
      amount: 350,
      qr_code: 'qr-1',
      merchant_op_id: 'op-1',
      signature: 'sig-1',
      items: [
        { productId: 1, quantity: 2 },
        { product_id: '3', quantity: '4' },
      ],
    };

    const dto = mapEnzonaWebhookToDto(raw);

    expect(dto).toBeInstanceOf(WebhookPagoDto);
    expect(dto).toMatchObject({
      transactionId: 'tx-1',
      status: 'completed',
      orderId: 101,
      amount: 350,
      qrCode: 'qr-1',
      merchantOpId: 'op-1',
      signature: 'sig-1',
      rawPayload: raw,
    });
    expect(dto.items).toEqual([
      { productId: 1, quantity: 2 },
      { productId: 3, quantity: 4 },
    ]);
  });

  it('usa vendor_identity_code como merchantOpId si falta merchant_op_id', () => {
    const dto = mapEnzonaWebhookToDto({
      transaction_id: 'tx-2',
      vendor_identity_code: 'VENDOR-9',
    });

    expect(dto.merchantOpId).toBe('VENDOR-9');
    expect(dto.status).toBeUndefined();
    expect(dto.orderId).toBeUndefined();
    expect(dto.amount).toBeUndefined();
    expect(dto.qrCode).toBeUndefined();
    expect(dto.signature).toBeUndefined();
    expect(dto.items).toBeUndefined();
  });

  it('deja campos opcionales undefined si faltan datos o no son numéricos', () => {
    const dto = mapEnzonaWebhookToDto({
      order_id: 'no-num',
      amount: 'xxx',
      status: null,
      qr_code: null,
      merchant_op_id: null,
      vendor_identity_code: null,
      signature: null,
      items: 'no-es-array',
    });

    expect(dto.transactionId).toBe('');
    expect(dto.status).toBeUndefined();
    expect(dto.orderId).toBeUndefined();
    expect(dto.amount).toBeUndefined();
    expect(dto.qrCode).toBeUndefined();
    expect(dto.merchantOpId).toBeUndefined();
    expect(dto.signature).toBeUndefined();
    expect(dto.items).toBeUndefined();
  });

  it('convierte items sin productId válido a 0 y quantity inválida a 0', () => {
    const dto = mapEnzonaWebhookToDto({
      transaction_id: 'tx-3',
      items: [{ product_id: undefined, quantity: 'x' }, {}],
    });

    expect(dto.items).toEqual([
      { productId: 0, quantity: 0 },
      { productId: 0, quantity: 0 },
    ]);
  });

  it('convierte order_id y amount 0 válidos y strings numéricos', () => {
    const dto = mapEnzonaWebhookToDto({
      transaction_id: 99,
      order_id: '0',
      amount: '12.5',
      status: 0,
    });

    expect(dto.transactionId).toBe('99');
    expect(dto.orderId).toBe(0);
    expect(dto.amount).toBe(12.5);
    expect(dto.status).toBe('0');
  });

  it('valida el DTO con class-validator', async () => {
    const { validate } = await import('class-validator');
    const valido = plainToInstance(WebhookPagoDto, { transactionId: 'tx' });
    await expect(validate(valido)).resolves.toEqual([]);

    const invalido = plainToInstance(WebhookPagoDto, { transactionId: 123, orderId: 'x' });
    expect((await validate(invalido)).length).toBeGreaterThan(0);
  });
});
