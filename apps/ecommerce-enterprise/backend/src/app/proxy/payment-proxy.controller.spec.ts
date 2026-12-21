import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { PaymentProxyController } from './payment-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('PaymentProxyController', () => {
  let app: INestApplication;
  let proxyService: { forward: jest.Mock };

  beforeEach(async () => {
    proxyService = {
      forward: jest.fn().mockResolvedValue({ success: true, data: 'mocked-response' }),
    };

    const mockJwtGuard = { canActivate: () => true };
    const mockRolesGuard = { canActivate: () => true };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [PaymentProxyController],
      providers: [{ provide: HttpProxyService, useValue: proxyService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(mockJwtGuard)
      .overrideGuard(RolesGuard)
      .useValue(mockRolesGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.clearAllMocks();
  });

  describe('/payments/create (POST)', () => {
    it('debe inyectar user_id del usuario autenticado en el body', async () => {
      const body = { amount: 100, currency: 'USD', orderId: 1 };
      const req = { user: { id: 42, rol: 'customer' } };
      const controller = app.get(PaymentProxyController);
      await controller.crearPago(body, req as any);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/create', 'POST',
        expect.objectContaining({ user_id: 42 }),
      );
    });

    it('debe funcionar sin user_id si no hay usuario en req', async () => {
      const body = { amount: 100, currency: 'USD', orderId: 1 };
      const controller = app.get(PaymentProxyController);
      await controller.crearPago(body, {} as any);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/create', 'POST',
        expect.not.objectContaining({ user_id: expect.anything() }),
      );
    });
  });

  describe('/payments/order/:orderId (GET)', () => {
    it('debe rechazar orderId no numérico', async () => {
      await request(app.getHttpServer())
        .get('/payments/order/abc')
        .expect(400);
    });

    it('debe aceptar orderId numérico y reenviar headers de usuario', async () => {
      const controller = app.get(PaymentProxyController);
      const req = { user: { id: 5, rol: 'customer' } };
      await controller.obtenerPorOrden(10, req as any);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/order/10', 'GET', undefined,
        { 'x-user-id': '5', 'x-user-rol': 'customer' },
      );
    });
  });

  describe('/payments/webhook/transfermovil (POST)', () => {
    it('debe reenviar header x-signature al payment-service', async () => {
      const controller = app.get(PaymentProxyController);
      await controller.webhookTransfermovil({ event: 'pay' }, 'sig-123');

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/webhook/transfermovil', 'POST',
        { event: 'pay' }, { 'x-signature': 'sig-123' },
      );
    });

    it('debe funcionar sin x-signature', async () => {
      const controller = app.get(PaymentProxyController);
      await controller.webhookTransfermovil({ event: 'pay' }, '' as any);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/webhook/transfermovil', 'POST',
        { event: 'pay' }, {},
      );
    });
  });

  describe('/payments/:id/refund (POST)', () => {
    it('está protegido por JwtAuthGuard y RolesGuard (además del rol admin)', () => {
      const guards = Reflect.getMetadata('__guards__', PaymentProxyController.prototype.reembolsoPago) ?? [];
      expect(guards).toEqual(expect.arrayContaining([JwtAuthGuard, RolesGuard]));
      const roles = Reflect.getMetadata('roles', PaymentProxyController.prototype.reembolsoPago);
      expect(roles).toEqual(['admin']);
    });

    it('reenvía el reembolso con el motivo al payment-service', async () => {
      const controller = app.get(PaymentProxyController);
      await controller.reembolsoPago(64, { reason: 'Cliente solicitó devolución' });

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/64/refund', 'POST',
        { reason: 'Cliente solicitó devolución' },
      );
    });

    it('reenvía body vacío cuando no hay motivo', async () => {
      const controller = app.get(PaymentProxyController);
      await controller.reembolsoPago(64, {});

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/64/refund', 'POST',
        expect.any(Object),
      );
    });

    it('rechaza un id de pago no numérico', async () => {
      await request(app.getHttpServer())
        .post('/payments/abc/refund')
        .expect(400);
    });
  });

  describe('/payments/:id/refund/manual (POST)', () => {
    it('está protegido por JwtAuthGuard y RolesGuard (además del rol admin)', () => {
      const guards = Reflect.getMetadata('__guards__', PaymentProxyController.prototype.reembolsoManualPago) ?? [];
      expect(guards).toEqual(expect.arrayContaining([JwtAuthGuard, RolesGuard]));
      const roles = Reflect.getMetadata('roles', PaymentProxyController.prototype.reembolsoManualPago);
      expect(roles).toEqual(['admin']);
    });

    it('reenvía la referencia y el usuario que registra el reembolso', async () => {
      const controller = app.get(PaymentProxyController);
      const req = { user: { id: 7, rol: 'admin' } };
      await controller.reembolsoManualPago(64, { reference: '2ZTnoCBUmYjd', reason: 'Devuelto en EnZona' }, req as any);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/64/refund/manual', 'POST',
        { reference: '2ZTnoCBUmYjd', reason: 'Devuelto en EnZona' },
        { 'x-user-id': '7' },
      );
    });

    it('rechaza un id de pago no numérico', async () => {
      await request(app.getHttpServer())
        .post('/payments/abc/refund/manual')
        .expect(400);
    });
  });

  describe('/payments/webhook (POST)', () => {
    it('debe reenviar el webhook de EnZona con x-signature al payment-service', async () => {
      const controller = app.get(PaymentProxyController);
      await controller.webhook({ transaction_id: 'qr-tx-1', order_id: 214 }, 'sig-456');

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/webhook', 'POST',
        { transaction_id: 'qr-tx-1', order_id: 214 }, { 'x-signature': 'sig-456' },
      );
    });

    it('debe funcionar sin x-signature', async () => {
      const controller = app.get(PaymentProxyController);
      await controller.webhook({ transaction_id: 'qr-tx-1' }, '' as any);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'payments', 'payments/webhook', 'POST',
        { transaction_id: 'qr-tx-1' }, {},
      );
    });
  });
});
