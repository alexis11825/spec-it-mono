import { TestBed } from '@angular/core/testing';
import { OrderService } from './order.service';
import { OdooHttpService } from './odoo-http.service';
import { ExchangeRateService } from './exchange-rate.service';
import { AuthService } from './auth.service';
import { IProducto, IOrden, IItemCarrito } from '../interfaces';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';

describe('OrderService', () => {
  let service: OrderService;
  let odooHttpMock: { get: jest.Mock; post: jest.Mock };
  let exchangeRateMock: { convertirSync: jest.Mock; cargarTasas: jest.Mock };
  let authMock: { usuario: ReturnType<typeof signal<any>> };

  const mockProducto: IProducto = {
    id: 1, nombre: 'Test', descripcion: 'Desc', precio: 100, stock: 10,
  };

  const mockItems: IItemCarrito[] = [
    { producto: mockProducto, cantidad: 2 },
  ];

  const mockOrden: IOrden = {
    id: 1,
    items: [{ productId: 1, quantity: 2, price: 100 }],
    total: 200,
    status: 'draft',
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    localStorage.clear();
    odooHttpMock = {
      get: jest.fn(),
      post: jest.fn(),
    };
    exchangeRateMock = {
      convertirSync: jest.fn((monto) => monto),
      cargarTasas: jest.fn(),
    };
    authMock = {
      usuario: signal({ id: 1, email: 'a@b.com', nombre: 'Test', rol: 'customer' }),
    };

    TestBed.configureTestingModule({
      providers: [
        OrderService,
        { provide: OdooHttpService, useValue: odooHttpMock },
        { provide: ExchangeRateService, useValue: exchangeRateMock },
        { provide: AuthService, useValue: authMock },
      ],
    });

    service = TestBed.inject(OrderService);
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('crearOrden', () => {
    it('debe crear una orden y agregarla a la señal', async () => {
      odooHttpMock.post.mockReturnValue(of(mockOrden));

      const result = await service.crearOrden(mockItems);

      expect(result).toEqual(mockOrden);
      expect(service.ordenes().length).toBe(1);
      expect(odooHttpMock.post).toHaveBeenCalledWith(
        '/orders',
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({ productId: 1, quantity: 2, price: 100 }),
          ]),
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            'x-idempotency-key': expect.stringMatching(/^ord_/),
          }),
        }),
      );
    });

    it('debe incluir userId si está disponible', async () => {
      odooHttpMock.post.mockReturnValue(of(mockOrden));

      await service.crearOrden(mockItems);

      const payload = odooHttpMock.post.mock.calls[0][1];
      expect(payload.userId).toBe(1);
    });

    it('debe retornar null y setear error si falla', async () => {
      odooHttpMock.post.mockReturnValue(throwError(() => new Error('Error servidor')));

      const result = await service.crearOrden(mockItems);

      expect(result).toBeNull();
      expect(service.error()).toBeTruthy();
      expect(service.cargando()).toBe(false);
    });

    it('debe reutilizar la clave en un reintento idéntico (recarga del checkout)', async () => {
      odooHttpMock.post.mockReturnValue(of(mockOrden));

      await service.crearOrden(mockItems);
      await service.crearOrden(mockItems);

      const primeraClave = odooHttpMock.post.mock.calls[0][2].headers['x-idempotency-key'];
      const segundaClave = odooHttpMock.post.mock.calls[1][2].headers['x-idempotency-key'];
      expect(segundaClave).toBe(primeraClave);
    });

    it('debe usar otra clave si cambia el contenido de la compra', async () => {
      odooHttpMock.post.mockReturnValue(of(mockOrden));

      await service.crearOrden(mockItems);
      await service.crearOrden([{ producto: { ...mockProducto, id: 2 }, cantidad: 1 }]);

      const primeraClave = odooHttpMock.post.mock.calls[0][2].headers['x-idempotency-key'];
      const segundaClave = odooHttpMock.post.mock.calls[1][2].headers['x-idempotency-key'];
      expect(segundaClave).not.toBe(primeraClave);
    });

    it('debe rotar la clave y reintentar ante ORDER_IDEMPOTENCY_STALE', async () => {
      odooHttpMock.post
        .mockReturnValueOnce(throwError(() => ({ status: 409, error: { code: 'ORDER_IDEMPOTENCY_STALE' } })))
        .mockReturnValueOnce(of(mockOrden));

      const result = await service.crearOrden(mockItems);

      expect(result).toEqual(mockOrden);
      expect(odooHttpMock.post).toHaveBeenCalledTimes(2);
      const primeraClave = odooHttpMock.post.mock.calls[0][2].headers['x-idempotency-key'];
      const segundaClave = odooHttpMock.post.mock.calls[1][2].headers['x-idempotency-key'];
      expect(segundaClave).not.toBe(primeraClave);

      // La clave rotada queda guardada: otro reintento la reutiliza.
      odooHttpMock.post.mockReturnValue(of(mockOrden));
      await service.crearOrden(mockItems);
      const terceraClave = odooHttpMock.post.mock.calls[2][2].headers['x-idempotency-key'];
      expect(terceraClave).toBe(segundaClave);
    });
  });

  describe('cargarOrdenes', () => {
    it('debe cargar órdenes del backend', async () => {
      odooHttpMock.get.mockReturnValue(of({ data: [mockOrden], total: 1, page: 1, limit: 20 }));

      await service.cargarOrdenes();

      expect(service.ordenes().length).toBe(1);
      expect(service.cargando()).toBe(false);
    });

    it('debe manejar error al cargar órdenes', async () => {
      odooHttpMock.get.mockReturnValue(throwError(() => new Error('Error')));

      await service.cargarOrdenes();

      expect(service.error()).toBeTruthy();
    });
  });

  describe('obtenerOrden', () => {
    it('debe retornar una orden por id', async () => {
      odooHttpMock.get.mockReturnValue(of(mockOrden));

      const result = await service.obtenerOrden(1);

      expect(result).toEqual(mockOrden);
    });

    it('debe retornar null si falla', async () => {
      odooHttpMock.get.mockReturnValue(throwError(() => new Error('Error')));

      const result = await service.obtenerOrden(999);

      expect(result).toBeNull();
    });
  });

  describe('cancelarOrden', () => {
    it('debe llamar al endpoint de cancelación', async () => {
      odooHttpMock.post.mockReturnValue(of({}));

      await service.cancelarOrden(1);

      expect(odooHttpMock.post).toHaveBeenCalledWith('/orders/1/cancel', {});
    });
  });

  describe('obtenerPuntosRecogida', () => {
    it('debe retornar puntos de recogida', async () => {
      const puntos = [{ id: 1, nombre: 'Punto 1', direccion: 'Calle 1', municipio: 'Centro', provincia: 'Habana', activo: true }];
      odooHttpMock.get.mockReturnValue(of(puntos));

      const result = await service.obtenerPuntosRecogida();

      expect(result.length).toBe(1);
    });

    it('debe retornar array vacío si falla', async () => {
      odooHttpMock.get.mockReturnValue(throwError(() => new Error('Error')));

      const result = await service.obtenerPuntosRecogida();

      expect(result).toEqual([]);
    });
  });
});

