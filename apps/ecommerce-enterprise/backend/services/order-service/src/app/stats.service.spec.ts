import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { StatsService } from './stats.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { FunnelEvent } from './funnel-event.entity';

describe('StatsService', () => {
  let service: StatsService;

  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

  const mockRevenueResult = [
    { date: today, revenue: '5000', orderCount: '8' },
    { date: yesterday, revenue: '3200', orderCount: '5' },
  ];

  const cerosPorEstado = {
    draft: 0,
    confirmed: 0,
    pending_verification: 0,
    paid: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    refunded: 0,
  };

  const mockStatusResult = [
    { status: 'draft', count: '3' },
    { status: 'confirmed', count: '7' },
    { status: 'paid', count: '20' },
    { status: 'cancelled', count: '2' },
  ];

  const mockTopProductsResult = [
    { productId: '1', nombre: 'Laptop HP', totalVendido: '23', ingresos: '15400.00' },
    { productId: '2', nombre: 'Mouse Logitech', totalVendido: '45', ingresos: '1350.00' },
  ];

  const createMockQb = (result: any[]) => ({
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue(result),
    getRawOne: jest.fn().mockResolvedValue(null),
  });

  const mockOrderRepo = {
    createQueryBuilder: jest.fn(),
  };

  const mockItemRepo = {
    createQueryBuilder: jest.fn(),
    manager: { query: jest.fn().mockResolvedValue([]) },
  };

  const mockFunnelRepo = {
    count: jest.fn(),
    create: jest.fn((dato) => dato),
    save: jest.fn(async (dato) => dato),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockItemRepo.manager.query.mockResolvedValue([]);
    mockFunnelRepo.create.mockImplementation((dato) => dato);
    mockFunnelRepo.save.mockImplementation(async (dato) => dato);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatsService,
        { provide: getRepositoryToken(Order), useValue: mockOrderRepo },
        { provide: getRepositoryToken(OrderItem), useValue: mockItemRepo },
        { provide: getRepositoryToken(FunnelEvent), useValue: mockFunnelRepo },
      ],
    }).compile();

    service = module.get<StatsService>(StatsService);
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('obtenerIngresos', () => {
    it('debería retornar ingresos y conteo de órdenes por día', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(createMockQb(mockRevenueResult));

      const result = await service.obtenerIngresos(7);

      expect(result).toHaveLength(7);
      expect(result[6].date).toBe(new Date().toISOString().split('T')[0]);
      expect(result[6].revenue).toBe(5000);
      expect(result[6].orderCount).toBe(8);
    });

    it('debería llenar días sin datos con ceros', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(createMockQb([]));

      const result = await service.obtenerIngresos(3);

      expect(result).toHaveLength(3);
      for (const dp of result) {
        expect(dp.revenue).toBe(0);
        expect(dp.orderCount).toBe(0);
      }
    });

    it('debería usar días por defecto = 7', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(createMockQb([]));

      const result = await service.obtenerIngresos(7);

      expect(result).toHaveLength(7);
    });
  });

  describe('obtenerOrdenesPorEstado', () => {
    it('debería retornar conteo agrupado por estado', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(createMockQb(mockStatusResult));

      const result = await service.obtenerOrdenesPorEstado();

      expect(result.draft).toBe(3);
      expect(result.confirmed).toBe(7);
      expect(result.paid).toBe(20);
      expect(result.cancelled).toBe(2);
    });

    it('debería retornar ceros si no hay órdenes', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(createMockQb([]));

      const result = await service.obtenerOrdenesPorEstado();

      expect(result).toEqual(cerosPorEstado);
    });

    it('debería ignorar estados desconocidos', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(
        createMockQb([{ status: 'estado_invalido', count: '5' }]),
      );

      const result = await service.obtenerOrdenesPorEstado();

      expect(result).toEqual(cerosPorEstado);
    });
  });

  describe('obtenerTopProductos', () => {
    it('debería retornar top productos más vendidos', async () => {
      mockItemRepo.createQueryBuilder.mockReturnValue(createMockQb(mockTopProductsResult));

      const result = await service.obtenerTopProductos(5);

      expect(result).toHaveLength(2);
      expect(result[0].productId).toBe(1);
      expect(result[0].nombre).toBe('Laptop HP');
      expect(result[0].totalVendido).toBe(23);
      expect(result[0].ingresos).toBe(15400);
    });

    it('debería usar nombre fallback si nombre es vacío', async () => {
      mockItemRepo.createQueryBuilder.mockReturnValue(
        createMockQb([{ productId: '99', nombre: '', totalVendido: '1', ingresos: '100' }]),
      );

      const result = await service.obtenerTopProductos(5);

      expect(result[0].nombre).toBe('Producto #99');
    });

    it('debería respetar el límite pasado', async () => {
      const qb = createMockQb(mockTopProductsResult);
      mockItemRepo.createQueryBuilder.mockReturnValue(qb);

      await service.obtenerTopProductos(3);

      expect(qb.limit).toHaveBeenCalledWith(3);
    });
  });

  describe('obtenerVentasPorLocalidad', () => {
    it('debería agrupar las ventas por localidad y convertir los números', async () => {
      const qb = createMockQb([
        { localidad: 'Nueva Gerona', ordenes: '4', ingresos: '2500.00' },
        { localidad: null, ordenes: '1', ingresos: '100' },
      ]);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.obtenerVentasPorLocalidad();

      expect(qb.select).toHaveBeenCalledWith(expect.stringContaining("'municipio'"), 'localidad');
      expect(result).toEqual([
        { localidad: 'Nueva Gerona', ordenes: 4, ingresos: 2500 },
        { localidad: 'Sin localidad', ordenes: 1, ingresos: 100 },
      ]);
    });
  });

  describe('obtenerMetricasEnvio', () => {
    const createShippingQb = (opts: { rawOne?: any; rawMany?: any[] }) => ({
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(opts.rawOne ?? {}),
      getRawMany: jest.fn().mockResolvedValue(opts.rawMany ?? []),
    });

    it('debería combinar resumen, tipos de envío y localidades', async () => {
      mockOrderRepo.createQueryBuilder
        .mockReturnValueOnce(
          createShippingQb({
            rawOne: {
              pedidos: '20',
              enviados: '15',
              entregados: '10',
              enTransito: '4',
              pendientesEnvio: '1',
              pendientesEnvio48h: '1',
              ingresoEnvio: '1500.50',
              pedidosEnvioGratis: '2',
              medianaEntregaDias: '2.5',
            },
          }),
        )
        .mockReturnValueOnce(
          createShippingQb({
            rawMany: [
              { tipo: 'domicilio', pedidos: '12' },
              { tipo: 'recogida', pedidos: '8' },
            ],
          }),
        )
        .mockReturnValueOnce(
          createShippingQb({
            rawMany: [
              { localidad: 'Nueva Gerona', pedidos: '8', enviados: '6', entregados: '4', diasEntrega: '3.5' },
              { localidad: null, pedidos: '2', enviados: null, entregados: null, diasEntrega: null },
            ],
          }),
        );

      const result = await service.obtenerMetricasEnvio(30);

      expect(result.pedidos).toBe(20);
      expect(result.enTransito).toBe(4);
      expect(result.entregados).toBe(10);
      expect(result.pendientesEnvio).toBe(1);
      expect(result.pendientesEnvio48h).toBe(1);
      expect(result.tasaEntrega).toBe(66.7);
      expect(result.medianaEntregaDias).toBe(2.5);
      expect(result.ingresoEnvio).toBe(1500.5);
      expect(result.pedidosEnvioGratis).toBe(2);
      expect(result.porTipo).toEqual([
        { tipo: 'domicilio', pedidos: 12 },
        { tipo: 'recogida', pedidos: 8 },
      ]);
      expect(result.porLocalidad[0]).toEqual({
        localidad: 'Nueva Gerona',
        pedidos: 8,
        enviados: 6,
        entregados: 4,
        tasaEntrega: 66.7,
        diasEntrega: 3.5,
      });
      expect(result.porLocalidad[1]).toEqual({
        localidad: 'Sin localidad',
        pedidos: 2,
        enviados: 0,
        entregados: 0,
        tasaEntrega: 0,
        diasEntrega: null,
      });
    });

    it('debería devolver ceros y nulos cuando no hay datos', async () => {
      mockOrderRepo.createQueryBuilder
        .mockReturnValueOnce(createShippingQb({}))
        .mockReturnValueOnce(createShippingQb({}))
        .mockReturnValueOnce(createShippingQb({}));

      const result = await service.obtenerMetricasEnvio(7);

      expect(result.pedidos).toBe(0);
      expect(result.tasaEntrega).toBe(0);
      expect(result.medianaEntregaDias).toBeNull();
      expect(result.porTipo).toEqual([]);
      expect(result.porLocalidad).toEqual([]);
    });

    it('redondea medianas, usa tipos por defecto y tolera resultados nulos', async () => {
      const qbResumen = createShippingQb({
        rawOne: {
          pedidos: '5',
          enviados: '3',
          entregados: '1',
          medianaEntregaDias: '2.345',
        },
      });
      const qbTipos = createShippingQb({ rawMany: [{ tipo: null, pedidos: null }] });
      const qbLocalidades = createShippingQb({
        rawMany: [
          {
            localidad: '',
            pedidos: '4',
            enviados: '2',
            entregados: '1',
            diasEntrega: '1.25',
          },
        ],
      });
      mockOrderRepo.createQueryBuilder
        .mockReturnValueOnce(qbResumen)
        .mockReturnValueOnce(qbTipos)
        .mockReturnValueOnce(qbLocalidades);

      const result = await service.obtenerMetricasEnvio(0);

      expect(result.tasaEntrega).toBe(33.3);
      expect(result.medianaEntregaDias).toBe(2.3);
      expect(result.porTipo).toEqual([{ tipo: 'domicilio', pedidos: 0 }]);
      expect(result.porLocalidad[0]).toEqual({
        localidad: 'Sin localidad',
        pedidos: 4,
        enviados: 2,
        entregados: 1,
        tasaEntrega: 50,
        diasEntrega: 1.3,
      });
    });

    it('tolera listas nulas en tipos y localidades y días fuera de rango', async () => {
      const qbResumen = createShippingQb({});
      qbResumen.getRawOne.mockResolvedValueOnce(null as any);
      const qbTipos = createShippingQb({});
      qbTipos.getRawMany.mockResolvedValueOnce(null as any);
      const qbLocalidades = createShippingQb({});
      qbLocalidades.getRawMany.mockResolvedValueOnce(null as any);
      mockOrderRepo.createQueryBuilder
        .mockReturnValueOnce(qbResumen)
        .mockReturnValueOnce(qbTipos)
        .mockReturnValueOnce(qbLocalidades);

      const result = await service.obtenerMetricasEnvio(9999);

      expect(result.pedidos).toBe(0);
      expect(result.porTipo).toEqual([]);
      expect(result.porLocalidad).toEqual([]);
    });
  });

  describe('obtenerTicketPromedio', () => {
    it('rellena todos los días con el ticket promedio o 0', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(
        createMockQb([{ date: today, ticketPromedio: '125.5' }]),
      );

      const result = await service.obtenerTicketPromedio(3);

      expect(result).toHaveLength(3);
      expect(result[2]).toEqual({ date: today, ticketPromedio: 125.5 });
      expect(result[0].ticketPromedio).toBe(0);
    });
  });

  describe('obtenerVentasPorMetodoPago', () => {
    it('agrupa por método de pago y usa etiqueta por defecto', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(
        createMockQb([
          { metodoPago: 'enzona', ordenes: '3', ingresos: '900' },
          { metodoPago: null, ordenes: '1', ingresos: '100' },
        ]),
      );

      const result = await service.obtenerVentasPorMetodoPago();

      expect(result).toEqual([
        { metodoPago: 'enzona', ordenes: 3, ingresos: 900 },
        { metodoPago: 'Sin especificar', ordenes: 1, ingresos: 100 },
      ]);
    });
  });

  describe('obtenerIngresosMensuales', () => {
    it('rellena los meses sin datos con ceros y conserva los presentes', async () => {
      const ahora = new Date();
      const actualKey = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
      mockOrderRepo.createQueryBuilder.mockReturnValue(
        createMockQb([{ month: actualKey, revenue: '500', orderCount: '4' }]),
      );

      const result = await service.obtenerIngresosMensuales(2);

      expect(result).toHaveLength(2);
      expect(result[1]).toEqual({ month: actualKey, revenue: 500, orderCount: 4 });
      expect(result[0]).toEqual({ month: expect.any(String), revenue: 0, orderCount: 0 });
    });
  });

  describe('obtenerResumenKpis', () => {
    it('convierte los KPIs del query crudo a números', async () => {
      const qb = createMockQb([]);
      qb.getRawOne.mockResolvedValueOnce({
        ventasHoy: '10',
        ventasMes: '100',
        ventasMesAnterior: '50',
        ordenesHoy: '1',
        ordenesMes: '4',
        ordenesMesAnterior: '2',
        ticketPromedioMes: '25',
      });
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      await expect(service.obtenerResumenKpis()).resolves.toEqual({
        ventasHoy: 10,
        ventasMes: 100,
        ventasMesAnterior: 50,
        ordenesHoy: 1,
        ordenesMes: 4,
        ordenesMesAnterior: 2,
        ticketPromedioMes: 25,
      });
      expect(qb.setParameters).toHaveBeenCalled();
    });

    it('devuelve ceros si la consulta no devuelve fila', async () => {
      mockOrderRepo.createQueryBuilder.mockReturnValue(createMockQb([]));

      await expect(service.obtenerResumenKpis()).resolves.toEqual({
        ventasHoy: 0,
        ventasMes: 0,
        ventasMesAnterior: 0,
        ordenesHoy: 0,
        ordenesMes: 0,
        ordenesMesAnterior: 0,
        ticketPromedioMes: 0,
      });
    });
  });

  describe('obtenerTopCategorias', () => {
    it('mapea categorías y usa etiqueta por defecto', async () => {
      mockItemRepo.manager.query.mockResolvedValueOnce([
        { categoria: 'Tecnología', totalVendido: '10', ingresos: '1000', ordenes: '3' },
        { categoria: null, totalVendido: '2', ingresos: '50', ordenes: '1' },
      ]);

      const result = await service.obtenerTopCategorias(5);

      expect(mockItemRepo.manager.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM order_items'),
        ['cancelled', 5],
      );
      expect(result).toEqual([
        { categoria: 'Tecnología', totalVendido: 10, ingresos: 1000, ordenes: 3 },
        { categoria: 'Sin categoría', totalVendido: 2, ingresos: 50, ordenes: 1 },
      ]);
    });
  });

  describe('registrarEvento', () => {
    it('guarda un evento válido con todos los campos', async () => {
      await service.registrarEvento({
        evento: 'visit',
        sessionId: 's-1',
        userId: 7,
        path: '/catalogo',
      });

      expect(mockFunnelRepo.create).toHaveBeenCalledWith({
        eventType: 'visit',
        sessionId: 's-1',
        userId: 7,
        path: '/catalogo',
      });
      expect(mockFunnelRepo.save).toHaveBeenCalled();
    });

    it('completa con null los campos opcionales ausentes', async () => {
      await service.registrarEvento({ evento: 'cart' });

      expect(mockFunnelRepo.create).toHaveBeenCalledWith({
        eventType: 'cart',
        sessionId: null,
        userId: null,
        path: null,
      });
    });

    it('rechaza un tipo de evento desconocido', async () => {
      await expect(service.registrarEvento({ evento: 'otro' })).rejects.toThrow(BadRequestException);
      expect(mockFunnelRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('obtenerEmbudo', () => {
    it('calcula tasas redondeadas a un decimal con compras desde órdenes', async () => {
      mockFunnelRepo.count
        .mockResolvedValueOnce(8) // visit
        .mockResolvedValueOnce(4) // cart
        .mockResolvedValueOnce(3); // checkout
      const qb = createMockQb([]);
      qb.getRawOne.mockResolvedValueOnce({ count: '2' });
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.obtenerEmbudo(30);

      expect(result).toEqual({
        visitas: 8,
        carrito: 4,
        checkout: 3,
        compra: 2,
        tasaVisitaCarrito: 50,
        tasaCarritoCheckout: 75,
        tasaCheckoutCompra: 66.7,
      });
    });

    it('devuelve tasas 0 cuando no hay etapas anteriores', async () => {
      mockFunnelRepo.count.mockResolvedValue(0);
      const qb = createMockQb([]);
      qb.getRawOne.mockResolvedValueOnce(null);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.obtenerEmbudo(7);

      expect(result.compra).toBe(0);
      expect(result.tasaVisitaCarrito).toBe(0);
      expect(result.tasaCarritoCheckout).toBe(0);
      expect(result.tasaCheckoutCompra).toBe(0);
    });
  });
});
