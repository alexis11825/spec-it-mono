import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { OrderProxyController } from './order-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { ShippingZonesService } from '../shipping/shipping-zones.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('OrderProxyController', () => {
  let controller: OrderProxyController;
  let proxyService: HttpProxyService;

  const cotizar = jest.fn();

  beforeEach(async () => {
    cotizar.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrderProxyController],
      providers: [
        {
          provide: HttpProxyService,
          useValue: {
            forward: jest.fn(),
          },
        },
        { provide: ShippingZonesService, useValue: { cotizar } },
      ],
    })
      // Los guards se sobrescriben para aislar la lógica del controlador
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<OrderProxyController>(OrderProxyController);
    proxyService = module.get<HttpProxyService>(HttpProxyService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('listar', () => {
    it('debe llamar a forward con los parámetros correctos', async () => {
      await controller.listar();
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'GET', undefined, undefined, {});
    });

    it('debe reenviar los filtros como query params', async () => {
      await controller.listar('paid', '2026-01-01', '2026-01-31', '7', '2', '20', 'ana');
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'GET', undefined, undefined, {
        status: 'paid',
        from: '2026-01-01',
        to: '2026-01-31',
        userId: '7',
        page: '2',
        limit: '20',
        q: 'ana',
      });
    });
  });

  describe('obtener', () => {
    it('debe llamar a forward con el ID en la ruta', async () => {
      const id = 'abc-123';
      await controller.obtener(id);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', `orders/${id}`, 'GET');
    });
  });

  describe('crear', () => {
    it('debe llamar a forward con POST, body y SIN headers si no se provee Authorization', async () => {
      const body = { items: [], total: 100 };
      await controller.crear(body, undefined);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'POST', body, undefined);
    });

    it('debe llamar a forward con POST, body y headers si se provee Authorization', async () => {
      const body = { items: [], total: 100 };
      const authHeader = 'Bearer my-token';
      const expectedHeaders = { Authorization: authHeader };
      
      await controller.crear(body, authHeader);
      
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'POST', body, expectedHeaders);
    });

    it('debe re-cotizar el envío cuando la provincia tiene zona activa', async () => {
      cotizar.mockResolvedValue({ zona: 'La Habana', localidad: null, costo: 350, envioGratis: false, metodosEnvio: ['mensajeria'] });
      const body = {
        currency: 'CUP',
        shippingCost: 1,
        direccionEnvio: { provincia: 'La Habana' },
        items: [{ productId: 1, quantity: 2, price: 100 }],
      };

      await controller.crear(body, undefined);

      expect(cotizar).toHaveBeenCalledWith('La Habana', 200, 0, undefined);
      expect(proxyService.forward).toHaveBeenCalledWith(
        'orders', 'orders', 'POST', { ...body, shippingCost: 350 }, undefined,
      );
    });

    it('debe pasar el municipio (pueblo) a la re-cotización', async () => {
      cotizar.mockResolvedValue({ zona: 'La Fe', localidad: 'La Fe', costo: 150, envioGratis: false, metodosEnvio: ['Domicilio'] });
      const body = {
        currency: 'CUP',
        shippingCost: 350,
        direccionEnvio: { provincia: 'Isla de la Juventud', municipio: 'La Fe' },
        items: [{ productId: 1, quantity: 1, price: 100 }],
      };

      await controller.crear(body, undefined);

      expect(cotizar).toHaveBeenCalledWith('Isla de la Juventud', 100, 0, 'La Fe');
      expect(proxyService.forward).toHaveBeenCalledWith(
        'orders', 'orders', 'POST', { ...body, shippingCost: 150 }, undefined,
      );
    });

    it('debe conservar el valor del cliente cuando la provincia no tiene zona', async () => {
      cotizar.mockResolvedValue({ zona: null, costo: 0, envioGratis: false, metodosEnvio: [] });
      const body = {
        currency: 'CUP',
        shippingCost: 999,
        direccionEnvio: { provincia: 'Provincia Sin Zona' },
        items: [],
      };

      await controller.crear(body, undefined);

      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'POST', body, undefined);
    });

    it('debe saltarse la re-cotización en recogida y fuera de CUP', async () => {
      const recogida = { tipoEnvio: 'recogida', shippingCost: 50, direccionEnvio: { provincia: 'La Habana' } };
      const mlc = { currency: 'MLC', shippingCost: 50, direccionEnvio: { provincia: 'La Habana' } };

      await controller.crear(recogida, undefined);
      await controller.crear(mlc, undefined);

      expect(cotizar).not.toHaveBeenCalled();
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'POST', recogida, undefined);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders', 'POST', mlc, undefined);
    });
  });

  describe('actualizarEstado', () => {
    it('debe llamar a forward con PATCH, ID en la ruta y body', async () => {
      const id = 'abc-123';
      const body = { status: 'COMPLETED' };
      await controller.actualizarEstado(id, body);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', `orders/${id}/status`, 'PATCH', body);
    });

    it('rechaza cambiar el estado a "refunded" (solo vía reembolso del pago)', () => {
      expect(() => controller.actualizarEstado('1', { status: 'refunded' }))
        .toThrow(ConflictException);
      expect(proxyService.forward).not.toHaveBeenCalled();
    });
  });

  describe('cancelar', () => {
    it('debe llamar a forward con POST y ID en la ruta', async () => {
      const id = 'order-456';
      await controller.cancelar(id);
      expect(proxyService.forward).toHaveBeenCalledWith('orders', `orders/${id}/cancel`, 'POST');
    });
  });

  describe('reactivar', () => {
    const id = '216';
    const forwardMock = () => proxyService.forward as jest.Mock;
    const req = { user: { id: 7, email: 'admin@test' } };

    it('debe verificar en EnZona, reactivar la orden, completar el pago y devolver paid', async () => {
      let ordenGets = 0;
      forwardMock().mockImplementation(async (service: string, path: string) => {
        if (service === 'orders' && path === `orders/${id}`) {
          ordenGets += 1;
          // Primera lectura: estado original; siguientes: resultado del saga.
          return { status: ordenGets === 1 ? 'pending' : 'paid' };
        }
        if (service === 'payments' && path.includes('/verify')) {
          return { verified: true, paymentStatus: 'completed', alreadyPaid: false, reason: null };
        }
        if (service === 'payments' && path.includes('/complete')) {
          return { paymentId: 64, orderId: 216, status: 'completed' };
        }
        return {};
      });

      const result = await controller.reactivar(id, {}, req);

      expect(result).toEqual({
        orderId: 216,
        status: 'paid',
        paymentStatus: 'completed',
        overridden: false,
      });
      expect(forwardMock()).toHaveBeenCalledWith('orders', `orders/${id}`, 'GET');
      expect(forwardMock()).toHaveBeenCalledWith('payments', `payments/order/${id}/reactivate/verify`, 'POST');
      expect(forwardMock()).toHaveBeenCalledWith(
        'orders',
        `orders/${id}/reactivate`,
        'POST',
        expect.objectContaining({ force: false }),
      );
      expect(forwardMock()).toHaveBeenCalledWith(
        'payments',
        `payments/order/${id}/reactivate/complete`,
        'POST',
        expect.objectContaining({ force: false }),
      );
    });

    it('debe lanzar ConflictException y no cambiar nada si EnZona no confirma el pago', async () => {
      forwardMock().mockImplementation(async (service: string, path: string) => {
        if (service === 'orders' && path === `orders/${id}`) {
          return { status: 'pending' };
        }
        return {
          verified: false,
          paymentStatus: 'pending',
          reason: 'EnZona reporta el pago como "pending". Solo se reactiva si está pagado.',
        };
      });

      await expect(controller.reactivar(id, {}, req)).rejects.toThrow(ConflictException);
      // Solo se leyó el estado original y se verificó: ni la orden ni el pago se tocaron
      expect(forwardMock()).toHaveBeenCalledTimes(2);
      expect(forwardMock()).toHaveBeenCalledWith('orders', `orders/${id}`, 'GET');
      expect(forwardMock()).toHaveBeenCalledWith('payments', `payments/order/${id}/reactivate/verify`, 'POST');
    });

    it('debe continuar con override si EnZona no confirma pero force=true', async () => {
      let ordenGets = 0;
      forwardMock().mockImplementation(async (service: string, path: string) => {
        if (service === 'orders' && path === `orders/${id}`) {
          ordenGets += 1;
          return { status: ordenGets === 1 ? 'pending' : 'paid' };
        }
        if (service === 'payments' && path.includes('/verify')) {
          return { verified: false, paymentStatus: 'pending', reason: 'QR sin status_code' };
        }
        return { status: 'completed' };
      });

      const result = await controller.reactivar(id, { force: true, reason: 'Soporte EnZona' }, req);

      expect(result).toEqual({
        orderId: 216,
        status: 'paid',
        paymentStatus: 'completed',
        overridden: true,
      });
      expect(forwardMock()).toHaveBeenCalledWith(
        'orders',
        `orders/${id}/reactivate`,
        'POST',
        expect.objectContaining({ force: true, reason: 'Soporte EnZona' }),
      );
      expect(forwardMock()).toHaveBeenCalledWith(
        'payments',
        `payments/order/${id}/reactivate/complete`,
        'POST',
        expect.objectContaining({ force: true }),
      );
    });

    it('debe revertir la orden a su estado original si falla la completación del pago', async () => {
      forwardMock().mockImplementation(async (service: string, path: string) => {
        if (service === 'orders' && path === `orders/${id}`) {
          return { status: 'pending' };
        }
        if (path.includes('/verify')) {
          return { verified: true, paymentStatus: 'completed', alreadyPaid: false, reason: null };
        }
        if (path.includes('/complete')) {
          throw new Error('EnZona no disponible');
        }
        return {};
      });

      await expect(controller.reactivar(id, {}, req)).rejects.toThrow('EnZona no disponible');
      expect(forwardMock()).toHaveBeenCalledWith(
        'orders',
        `orders/${id}/reactivate/rollback`,
        'POST',
        expect.objectContaining({ status: 'pending' }),
      );
    });
  });

  describe('documentos', () => {
    it('debe listar los documentos de la orden', async () => {
      await controller.listarDocumentos('12');
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders/12/documents', 'GET');
    });

    it('debe reenviar el multipart tal cual al subir un documento', async () => {
      const cuerpo = Buffer.from('--boundary\r\ncontenido\r\n--boundary--');
      const req: any = {
        headers: { 'content-type': 'multipart/form-data; boundary=boundary' },
        on: (evento: string, cb: (...args: any[]) => void) => {
          if (evento === 'data') cb(cuerpo);
          if (evento === 'end') cb();
          return req;
        },
      };

      await controller.subirDocumento('12', req);

      expect(proxyService.forward).toHaveBeenCalledWith(
        'orders',
        'orders/12/documents',
        'POST',
        cuerpo,
        { 'Content-Type': 'multipart/form-data; boundary=boundary' },
      );
    });

    it('debe rechazar una subida que no sea multipart', async () => {
      await expect(
        controller.subirDocumento('12', { headers: { 'content-type': 'application/json' } }),
      ).rejects.toThrow(BadRequestException);
      expect(proxyService.forward).not.toHaveBeenCalled();
    });

    it('debe descargar el documento con su mime y nombre', async () => {
      const forward = proxyService.forward as jest.Mock;
      forward.mockImplementation(async (_servicio: string, path: string) => {
        if (path === 'orders/12/documents') {
          return [{ id: 'doc-1', nombre: 'manifiesto.pdf', mime: 'application/pdf' }];
        }
        return Buffer.from('%PDF-1.4');
      });
      const res = { setHeader: jest.fn(), send: jest.fn() };

      await controller.descargarDocumento('12', 'doc-1', res as any);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        expect.stringContaining('manifiesto.pdf'),
      );
      expect(res.send).toHaveBeenCalledWith(Buffer.from('%PDF-1.4'));
    });

    it('debe lanzar 404 si el documento no está en la lista', async () => {
      (proxyService.forward as jest.Mock).mockResolvedValue([]);
      const res = { setHeader: jest.fn(), send: jest.fn() };

      await expect(controller.descargarDocumento('12', 'doc-x', res as any)).rejects.toThrow(
        'Documento no encontrado',
      );
    });

    it('debe eliminar el documento', async () => {
      await controller.eliminarDocumento('12', 'doc-1');
      expect(proxyService.forward).toHaveBeenCalledWith(
        'orders',
        'orders/12/documents/doc-1',
        'DELETE',
      );
    });
  });

  describe('comprobantes contables', () => {
    it('debe listar los comprobantes de la orden', async () => {
      await controller.listarComprobantes('12');
      expect(proxyService.forward).toHaveBeenCalledWith('orders', 'orders/12/comprobantes', 'GET');
    });

    it('debe reintentar la sincronización de un comprobante', async () => {
      await controller.reintentarComprobante('12', '7');
      expect(proxyService.forward).toHaveBeenCalledWith(
        'orders',
        'orders/12/comprobantes/7/reintentar',
        'POST',
      );
    });
  });
});