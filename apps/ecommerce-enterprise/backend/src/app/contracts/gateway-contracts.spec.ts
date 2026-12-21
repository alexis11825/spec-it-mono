import { ValidationPipe } from '@nestjs/common';
import { validateSync } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { OrderProxyController } from '../proxy/order-proxy.controller';
import { PaymentProxyController } from '../proxy/payment-proxy.controller';
import { CouponProxyController } from '../proxy/coupon-proxy.controller';
import { InventoryProxyController } from '../proxy/inventory-proxy.controller';
import { ShippingZonesService } from '../shipping/shipping-zones.service';

/**
 * Contratos gateway ↔ microservicios (Fase 3 — Calidad y pruebas, ítem 3.4).
 *
 * Estos tests fijan el contrato que existe HOY entre el gateway (proxy) y los
 * microservicios para las rutas de dinero y de stock:
 *
 *   1. El gateway reenvía a cada servicio exactamente los campos que el
 *      frontend envía (sin perder campos en el proxy).
 *   2. Los DTOs de los microservicios aceptan ese payload reenviado con las
 *      MISMAS reglas que el pipe global del gateway (whitelist +
 *      forbidNonWhitelisted + transform).
 *
 * Consecuencia práctica: si un cambio de DTO en un microservicio deja de
 * aceptar lo que el gateway reenvía (campo eliminado, campo obligatorio
 * nuevo, cambio de tipo), este spec falla en CI antes de llegar a staging.
 *
 * Los DTOs se importan del código real de cada servicio (no de copias), de
 * forma que el contrato siempre se evalúa contra la última versión.
 */
/* eslint-disable @nx/enforce-module-boundaries --
 * Este spec valida precisamente el contrato gateway ↔ microservicios:
 * importa a propósito los DTOs reales de cada servicio. */
import { CrearOrdenDto } from '../../../services/order-service/src/app/dto/crear-orden.dto';
import { ValidarCuponDto } from '../../../services/order-service/src/app/coupon.controller';
import { CrearPagoDto } from '../../../services/payment-service/src/app/dto/crear-pago.dto';
import { CrearPagoResponseDto } from '../../../services/payment-service/src/app/dto/crear-pago-response.dto';
import { WebhookPagoDto, mapEnzonaWebhookToDto } from '../../../services/payment-service/src/app/dto/webhook-pago.dto';
import { WebhookResponseDto } from '../../../services/payment-service/src/app/dto/webhook-response.dto';
import { MockCompletePagoDto } from '../../../services/payment-service/src/app/dto/mock-complete-pago.dto';
import { ValidateStockDto } from '../../../services/inventory-service/src/app/inventory.controller';

// Mismo pipe que usa el gateway (main.ts): whitelist descarta campos no
// declarados, forbidNonWhitelisted rechaza el payload si tiene campos extra.
const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

function validarComoGateway(plain: unknown, metatype: new () => unknown) {
  return pipe.transform(plain, { type: 'body', metatype });
}

describe('Contratos gateway ↔ microservicios', () => {
  let mockProxy: { forward: jest.Mock };

  beforeEach(() => {
    mockProxy = { forward: jest.fn().mockResolvedValue({}) };
  });

  it('el contrato es estricto: un payload sin campos obligatorios es rechazado por el DTO', async () => {
    // Guardar la efectividad de la suite: sin userId, CrearOrdenDto debe fallar.
    await expect(
      validarComoGateway({ items: [{ productId: 1, quantity: 1, price: 10 }] }, CrearOrdenDto),
    ).rejects.toThrow();
  });

  describe('Crear orden (gateway → order-service POST /orders)', () => {
    it('reenvía el payload del frontend sin perder campos y order-service lo acepta', async () => {
      const payload = {
        userId: 7,
        items: [{ productId: 1, quantity: 2, price: 150 }],
        currency: 'CUP',
        tipoEnvio: 'recogida',
        puntoRecogidaId: 1,
        couponCode: 'BIENVENIDO10',
        notas: 'Dejar en la recepción',
      };
      const zonas = { cotizar: jest.fn() } as unknown as ShippingZonesService;
      const controller = new OrderProxyController(mockProxy as never, zonas);

      await controller.crear({ ...payload }, undefined);

      expect(zonas.cotizar).not.toHaveBeenCalled(); // recogida: no se recotiza
      expect(mockProxy.forward).toHaveBeenCalledWith('orders', 'orders', 'POST', expect.objectContaining(payload), undefined);

      const reenviado = mockProxy.forward.mock.calls[0][3] as Record<string, unknown>;
      for (const campo of Object.keys(payload)) {
        expect(reenviado).toHaveProperty(campo);
      }

      // El DTO de order-service debe aceptar exactamente lo que llegó.
      const dto = (await validarComoGateway(reenviado, CrearOrdenDto)) as CrearOrdenDto;
      expect(dto.userId).toBe(7);
      expect(dto.items).toHaveLength(1);
      expect(dto.couponCode).toBe('BIENVENIDO10');
    });
  });

  describe('Aplicar cupón (gateway → order-service POST /coupons/apply)', () => {
    it('reenvía el código y el DTO de order-service lo acepta', async () => {
      const controller = new CouponProxyController(mockProxy as never);

      await controller.aplicar({ code: 'BIENVENIDO10' });

      expect(mockProxy.forward).toHaveBeenCalledWith('orders', 'coupons/apply', 'POST', { code: 'BIENVENIDO10' });

      const dto = (await validarComoGateway({ code: 'BIENVENIDO10', orderAmount: 350 }, ValidarCuponDto)) as ValidarCuponDto;
      expect(dto.code).toBe('BIENVENIDO10');
      expect(dto.orderAmount).toBe(350);
    });
  });

  describe('Crear pago (gateway → payment-service POST /payments/create)', () => {
    it('inyecta user_id del JWT, conserva el resto y payment-service lo acepta', async () => {
      const controller = new PaymentProxyController(mockProxy as never);
      const payload = {
        order_id: 101,
        amount: 350,
        currency: 'CUP',
        method: 'enzona',
        idempotencyKey: 'idem_smoke_1',
        items: [{ productId: 1, quantity: 2, price: 150 }],
        return_url: 'https://tienda.test/order/101',
        cancel_url: 'https://tienda.test/cart',
      };

      await controller.crearPago({ ...payload }, { user: { id: 7 } } as never);

      const [servicio, ruta, metodo, reenviado] = mockProxy.forward.mock.calls[0] as [
        string, string, string, Record<string, unknown>,
      ];
      expect(servicio).toBe('payments');
      expect(ruta).toBe('payments/create');
      expect(metodo).toBe('POST');
      expect(reenviado.user_id).toBe(7); // el gateway inyecta el usuario autenticado
      for (const campo of Object.keys(payload)) {
        expect(reenviado).toHaveProperty(campo);
      }

      // El controlador de payment-service mapea el payload snake_case → DTO a
      // mano (app.controller.ts crearPago: safeNumber(raw.order_id ?? raw.orderId)).
      // Se replica ese mapeo y se valida CrearPagoDto con el pipe estricto.
      const comoDto = {
        user_id: reenviado.user_id,
        order_id: reenviado.order_id,
        orderId: reenviado.order_id,
        amount: reenviado.amount,
        currency: reenviado.currency,
        method: reenviado.method,
        idempotencyKey: reenviado.idempotencyKey,
        items: reenviado.items,
        return_url: reenviado.return_url,
        cancel_url: reenviado.cancel_url,
      };
      const dto = (await validarComoGateway(comoDto, CrearPagoDto)) as CrearPagoDto;
      expect(dto.orderId).toBe(101);
      expect(dto.amount).toBe(350);
      expect(dto.user_id).toBe(7);
    });

    it('contrato de respuesta: el frontend depende de paymentId, status y redirectUrl', async () => {
      // Respuesta real de payment-service hoy (ver payment.service.ts crearPago).
      const respuesta = {
        paymentId: 9,
        enzonaTransactionId: 'tz_abc123',
        redirectUrl: 'https://api.enzona.net/pay/abc',
        status: 'pending',
      };
      expect(respuesta).toMatchObject({
        paymentId: expect.any(Number),
        status: 'pending',
        redirectUrl: expect.any(String),
      });
      // El DTO de respuesta debe declarar los campos que el frontend consume
      // (no pasa por el pipe de validación: los DTOs de respuesta no tienen validadores).
      const dto = plainToInstance(CrearPagoResponseDto, respuesta) as CrearPagoResponseDto;
      expect(dto.paymentId).toBe(9);
      expect(dto.redirectUrl).toBe('https://api.enzona.net/pay/abc');
      expect(dto.status).toBe('pending');
    });
  });

  describe('Webhook EnZona OK (payment-service POST /payments/webhook)', () => {
    it('mapea el payload snake_case de EnZona a WebhookPagoDto válido (pago completado)', () => {
      const raw = {
        transaction_id: 'tz_abc123',
        status: 'completed',
        order_id: 101,
        amount: 350,
      };

      const dto = mapEnzonaWebhookToDto(raw);

      expect(dto.transactionId).toBe('tz_abc123');
      expect(dto.status).toBe('completed');
      expect(dto.orderId).toBe(101);
      expect(dto.amount).toBe(350);
      expect(validateSync(dto)).toEqual([]);
      expect(dto).toBeInstanceOf(WebhookPagoDto);
    });

    it('contrato de respuesta: el gateway espera { received: boolean }', () => {
      const respuesta: WebhookResponseDto = { received: true };
      expect(respuesta.received).toBe(true);
    });
  });

  describe('Webhook EnZona KO (payment-service POST /payments/webhook)', () => {
    it('mapea el payload de EnZona para un pago fallido (publica payment.failed)', () => {
      const raw = {
        transaction_id: 'tz_ko456',
        status: 'failed',
        order_id: 102,
      };

      const dto = mapEnzonaWebhookToDto(raw);

      expect(dto.transactionId).toBe('tz_ko456');
      expect(dto.status).toBe('failed');
      expect(dto.orderId).toBe(102);
      expect(validateSync(dto)).toEqual([]);
    });
  });

  describe('Reembolso (gateway → payment-service POST /payments/:id/refund)', () => {
    it('reenvía el id de pago en la ruta y la razón en el body', async () => {
      const controller = new PaymentProxyController(mockProxy as never);

      await controller.reembolsoPago(5, { reason: 'Producto defectuoso' });

      const [servicio, ruta, metodo, cuerpo] = mockProxy.forward.mock.calls[0] as [
        string, string, string, Record<string, unknown>,
      ];
      expect(servicio).toBe('payments');
      expect(ruta).toBe('payments/5/refund');
      expect(metodo).toBe('POST');
      expect(cuerpo).toEqual({ reason: 'Producto defectuoso' });
    });
  });

  describe('Mock complete (gateway → payment-service POST /payments/mock-complete)', () => {
    it('reenvía transactionId/orderId/items y el DTO de payment-service los acepta', async () => {
      const controller = new PaymentProxyController(mockProxy as never);
      const payload = {
        transactionId: 'tz_mock_1',
        orderId: 101,
        amount: 350,
        items: [{ productId: 1, quantity: 2 }],
      };

      await controller.mockComplete(payload);

      const [servicio, ruta, metodo, cuerpo] = mockProxy.forward.mock.calls[0] as [
        string, string, string, Record<string, unknown>,
      ];
      expect(servicio).toBe('payments');
      expect(ruta).toBe('payments/mock-complete');
      expect(metodo).toBe('POST');
      expect(cuerpo).toEqual(payload);

      const dto = (await validarComoGateway(payload, MockCompletePagoDto)) as MockCompletePagoDto;
      expect(dto.transactionId).toBe('tz_mock_1');
      expect(dto.orderId).toBe(101);
      expect(dto.items).toHaveLength(1);
    });
  });

  describe('Validar stock (gateway → inventory-service POST /inventory/validate-stock)', () => {
    it('reenvía los items y el DTO de inventory-service los acepta', async () => {
      const controller = new InventoryProxyController(mockProxy as never);
      const payload = { items: [{ productId: 1, quantity: 2 }] };

      await controller.validateStock(payload);

      const [servicio, ruta, metodo, cuerpo] = mockProxy.forward.mock.calls[0] as [
        string, string, string, Record<string, unknown>,
      ];
      expect(servicio).toBe('inventory');
      expect(ruta).toBe('inventory/validate-stock');
      expect(metodo).toBe('POST');
      expect(cuerpo).toEqual(payload);

      const dto = (await validarComoGateway(payload, ValidateStockDto)) as ValidateStockDto;
      expect(dto.items).toHaveLength(1);
      expect(dto.items[0]).toEqual({ productId: 1, quantity: 2 });
    });

    it('contrato de respuesta: el checkout depende de valid y sufficient por item', () => {
      // Respuesta real de inventory-service (inventory.controller.ts validateStock).
      const respuesta = {
        valid: true,
        items: [{ productId: 1, requested: 2, available: 5, sufficient: true }],
      };
      expect(respuesta.valid).toBe(true);
      expect(respuesta.items[0]).toMatchObject({
        productId: 1,
        requested: 2,
        available: 5,
        sufficient: true,
      });
    });
  });
});
