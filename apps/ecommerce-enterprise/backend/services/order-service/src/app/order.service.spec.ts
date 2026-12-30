import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { OrderService } from './order.service';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { OrderStatusHistory } from './order-status-history.entity';
import { CouponService } from './coupon.service';
import { OutboxService } from '@project/outbox';

describe('OrderService', () => {
  let service: OrderService;

  const mockOrderRepo = {
    find: jest.fn(),
    findAndCount: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockItemRepo = {
    find: jest.fn(),
    save: jest.fn(),
  };

  const mockHistoryRepo = {
    find: jest.fn().mockResolvedValue([]),
    save: jest.fn(),
    create: jest.fn(),
  };

  const crearMockOrderQb = (ordenes: any[], total?: number) => {
    const qb: any = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([ordenes, total ?? ordenes.length]),
    };
    return qb;
  };

  const mockCouponService = {
    validarCupon: jest.fn(),
  };

  const crearMockCuponQb = (affected: number) => ({
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected }),
  });

  const crearMockCouponUsageQb = () => ({
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ identifiers: [{ id: 1 }] }),
  });

  const createMockQueryRunner = () => ({
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager: {
      create: jest.fn().mockImplementation((_, data) => data),
      save: jest.fn().mockImplementation((data) => {
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      }),
      createQueryBuilder: jest.fn().mockImplementation(() => {
        const couponQb = crearMockCuponQb(1);
        const usageQb = crearMockCouponUsageQb();
        let callCount = 0;
        return {
          update: (...args: any[]) => { callCount++; return couponQb.update(...args); },
          set: (...args: any[]) => couponQb.set(...args),
          where: (...args: any[]) => couponQb.where(...args),
          insert: () => usageQb.insert(),
          into: (...args: any[]) => usageQb.into(...args),
          values: (...args: any[]) => usageQb.values(...args),
          execute: () => callCount > 0 && callCount <= 1 ? couponQb.execute() : usageQb.execute(),
        };
      }),
    },
  });

  let mockQueryRunner: ReturnType<typeof createMockQueryRunner>;

  const mockDataSource = {
    createQueryRunner: jest.fn(),
    query: jest.fn(),
  };

  const mockOutbox = { guardar: jest.fn(), guardarTransaccional: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQueryRunner = createMockQueryRunner();
    mockDataSource.createQueryRunner.mockReturnValue(mockQueryRunner);
    mockDataSource.query.mockImplementation(async (sql: string) => {
      if (String(sql).includes('nextval')) {
        return [{ secuencia: 42 }];
      }
      return [{ email: 'cliente@test.cu', nombre: 'Cliente', notificaciones_email: true }];
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderService,
        { provide: getRepositoryToken(Order), useValue: mockOrderRepo },
        { provide: getRepositoryToken(OrderItem), useValue: mockItemRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: getRepositoryToken(OrderStatusHistory), useValue: mockHistoryRepo },
        { provide: OutboxService, useValue: mockOutbox },
        { provide: CouponService, useValue: mockCouponService },
        { provide: ConfigService, useValue: { get: (_clave: string, defecto: unknown) => defecto } },
      ],
    }).compile();

    service = module.get<OrderService>(OrderService);
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('obtenerTodas', () => {
    it('debería retornar órdenes ordenadas por id DESC', async () => {
      const ordenes = [{ id: 2 }, { id: 1 }];
      const qb = crearMockOrderQb(ordenes, 2);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.obtenerTodas();

      expect(result.data).toEqual(ordenes);
      expect(result.total).toBe(2);
      expect(qb.orderBy).toHaveBeenCalledWith('o.id', 'DESC');
    });

    it('debería filtrar por userId si se provee', async () => {
      const ordenes = [{ id: 2, userId: 5 }];
      const qb = crearMockOrderQb(ordenes, 1);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      const result = await service.obtenerTodas(5, 1, 10);

      expect(result.data).toEqual(ordenes);
      expect(qb.andWhere).toHaveBeenCalledWith('o.user_id = :userId', { userId: 5 });
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(10);
    });

    it('debería aplicar filtros de estado y rango de fechas', async () => {
      const ordenes = [{ id: 3, status: 'paid' }];
      const qb = crearMockOrderQb(ordenes, 1);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      await service.obtenerTodas(undefined, undefined, undefined, {
        status: 'paid',
        from: '2026-01-01',
        to: '2026-12-31',
      });

      expect(qb.andWhere).toHaveBeenCalledWith('o.status = :status', { status: 'paid' });
      expect(qb.andWhere).toHaveBeenCalledWith('o.created_at >= CAST(:from AS date)', { from: '2026-01-01' });
      expect(qb.andWhere).toHaveBeenCalledWith(
        "o.created_at < CAST(:to AS date) + INTERVAL '1 day'",
        { to: '2026-12-31' },
      );
    });

    it('debería comparar con <= cuando la fecha límite trae hora', async () => {
      const qb = crearMockOrderQb([], 0);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      await service.obtenerTodas(undefined, undefined, undefined, {
        from: '2026-01-01T08:30:00Z',
        to: '2026-12-31T23:59:59Z',
      });

      expect(qb.andWhere).toHaveBeenCalledWith('o.created_at >= :from', { from: '2026-01-01T08:30:00Z' });
      expect(qb.andWhere).toHaveBeenCalledWith('o.created_at <= :to', { to: '2026-12-31T23:59:59Z' });
    });

    it('debería buscar por número de orden, cliente, nombre o email', async () => {
      const qb = crearMockOrderQb([], 0);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);

      await service.obtenerTodas(undefined, undefined, undefined, { q: 'ana' });

      expect(qb.leftJoin).toHaveBeenCalledWith('users', 'u', 'u.id = o.user_id');
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('u.email ILIKE :qLike'),
        { qLike: '%ana%' },
      );
    });
  });

  describe('obtenerPorId', () => {
    it('debería retornar la orden si existe', async () => {
      const orden = { id: 1, items: [] };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      const result = await service.obtenerPorId(1);
      expect(result).toEqual(orden);
    });

    it('debería lanzar NotFoundException si no existe', async () => {
      mockOrderRepo.findOne.mockResolvedValue(null);
      await expect(service.obtenerPorId(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('obtenerPorIdYUserId', () => {
    it('debería retornar la orden si pertenece al usuario', async () => {
      const orden = { id: 1, userId: 42, items: [] };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      const result = await service.obtenerPorIdYUserId(1, 42);
      expect(result).toEqual(orden);
      expect(mockOrderRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1, userId: 42 },
        relations: ['items'],
      });
    });

    it('debería lanzar NotFoundException si la orden no pertenece al usuario', async () => {
      mockOrderRepo.findOne.mockResolvedValue(null);
      await expect(service.obtenerPorIdYUserId(1, 99)).rejects.toThrow(NotFoundException);
    });
  });

  describe('crear', () => {
    it('debería crear una orden con items en transacción', async () => {
      const dto = {
        items: [
          { productId: 1, quantity: 2, price: 10 },
          { productId: 2, quantity: 1, price: 25 },
        ],
        userId: 1,
      };

      const result = await service.crear(dto);

      expect(mockQueryRunner.connect).toHaveBeenCalled();
      expect(mockQueryRunner.startTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.release).toHaveBeenCalled();
      expect(result.items).toHaveLength(2);
    });

    it('debería hacer rollback si falla la creación', async () => {
      mockQueryRunner.manager.save.mockRejectedValue(new Error('DB error'));

      await expect(
        service.crear({ items: [{ productId: 1, quantity: 1, price: 10 }], userId: 1 }),
      ).rejects.toThrow('DB error');

      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.release).toHaveBeenCalled();
    });

    it('no publica order.created si el Outbox transaccional falla', async () => {
      mockOutbox.guardarTransaccional.mockRejectedValueOnce(new Error('outbox caído'));

      await expect(
        service.crear({ items: [{ productId: 1, quantity: 1, price: 10 }], userId: 1 }),
      ).rejects.toThrow('outbox caído');

      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });

    describe('idempotencia por clave', () => {
      const compra = {
        items: [{ productId: 1, quantity: 1, price: 10 }],
        userId: 1,
        idempotencyKey: 'ord_abc12345',
      };

      it('debería devolver la orden existente sin abrir transacción', async () => {
        const existente = { id: 77, userId: 1, status: 'draft', items: [] };
        mockOrderRepo.findOne.mockResolvedValueOnce(existente);

        const result = await service.crear(compra);

        expect(result).toBe(existente);
        expect(mockOrderRepo.findOne).toHaveBeenCalledWith({
          where: { userId: 1, idempotencyKey: 'ord_abc12345' },
          relations: ['items'],
        });
        expect(mockDataSource.createQueryRunner).not.toHaveBeenCalled();
      });

      it('debería rechazar con ORDER_IDEMPOTENCY_STALE si la orden de esa clave está cancelada', async () => {
        mockOrderRepo.findOne.mockResolvedValueOnce({ id: 9, userId: 1, status: 'cancelled', items: [] });

        const error = await service.crear(compra).catch(e => e);

        expect(error).toBeInstanceOf(ConflictException);
        expect(error.getResponse()).toMatchObject({
          code: 'ORDER_IDEMPOTENCY_STALE',
          orderId: 9,
        });
      });

      it('debería rechazar con ORDER_IDEMPOTENCY_STALE si la orden fue reembolsada', async () => {
        mockOrderRepo.findOne.mockResolvedValueOnce({ id: 10, userId: 1, status: 'refunded', items: [] });

        const error = await service.crear(compra).catch(e => e);

        expect(error).toBeInstanceOf(ConflictException);
        expect(error.getResponse()).toMatchObject({ code: 'ORDER_IDEMPOTENCY_STALE', orderId: 10 });
      });

      it('debería devolver la orden ganadora si el INSERT choca con el índice único', async () => {
        mockOrderRepo.findOne
          .mockResolvedValueOnce(null) // pre-check: aún no existe
          .mockResolvedValueOnce({ id: 12, userId: 1, status: 'draft', items: [] }); // tras 23505
        const duplicado: any = new Error(
          'duplicate key value violates unique constraint "ux_orders_user_idempotency"',
        );
        duplicado.code = '23505';
        duplicado.constraint = 'ux_orders_user_idempotency';
        mockQueryRunner.manager.save.mockRejectedValueOnce(duplicado);

        const result = await service.crear(compra);

        expect(result).toMatchObject({ id: 12 });
        expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
      });

      it('debería propagar otras violaciones de unicidad (p. ej. uso de cupón)', async () => {
        mockOrderRepo.findOne.mockResolvedValueOnce(null);
        const otro: any = new Error('duplicate key value violates unique constraint "uq_coupon_usage"');
        otro.code = '23505';
        otro.constraint = 'uq_coupon_usage';
        mockQueryRunner.manager.save.mockRejectedValueOnce(otro);

        await expect(service.crear(compra)).rejects.toThrow('uq_coupon_usage');
        expect(mockOrderRepo.findOne).toHaveBeenCalledTimes(1);
      });
    });

    it('debería almacenar nombre como null si no se provee', async () => {
      const dto = {
        items: [{ productId: 5, quantity: 1, price: 100 }],
        userId: 1,
      };

      // Capturar los items que se pasan a save()
      const saveCalls: any[][] = [];
      mockQueryRunner.manager.save.mockImplementation((data) => {
        saveCalls.push(Array.isArray(data) ? data : [data]);
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      });

      await service.crear(dto);

      // La segunda llamada a save() es la de los items
      const itemsCall = saveCalls[1];
      expect(itemsCall[0].nombre).toBeNull();
    });

    it('debería almacenar nombre si se provee', async () => {
      const dto = {
        items: [{ productId: 5, quantity: 1, price: 100, nombre: 'Mouse' }],
        userId: 1,
      };

      const saveCalls: any[][] = [];
      mockQueryRunner.manager.save.mockImplementation((data) => {
        saveCalls.push(Array.isArray(data) ? data : [data]);
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      });

      await service.crear(dto);

      const itemsCall = saveCalls[1];
      expect(itemsCall[0].nombre).toBe('Mouse');
    });

    it('debería calcular el descuento en el servidor e ignorar el valor enviado por el cliente', async () => {
      mockCouponService.validarCupon.mockResolvedValue({
        id: 1,
        code: 'BIENVENIDO10',
        discountPercent: 10,
        description: null,
        freeShipping: false,
        minOrderAmount: 0,
        perUserLimit: 1,
      });
      const couponQb = crearMockCuponQb(1);
      const usageQb = crearMockCouponUsageQb();
      let qbCallCount = 0;
      mockQueryRunner.manager.createQueryBuilder.mockImplementation(() => {
        qbCallCount++;
        if (qbCallCount === 1) {
          return couponQb;
        }
        return usageQb;
      });

      const saveCalls: any[][] = [];
      mockQueryRunner.manager.save.mockImplementation((data) => {
        saveCalls.push(Array.isArray(data) ? data : [data]);
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      });

      const result = await service.crear({
        items: [{ productId: 1, quantity: 1, price: 1000 }],
        userId: 1,
        couponCode: 'BIENVENIDO10',
        discountAmount: 999, // valor manipulado por el cliente — debe ignorarse
      });

      expect(mockCouponService.validarCupon).toHaveBeenCalledWith('BIENVENIDO10', 1000, 1);
      const ordenCreada = saveCalls[0][0];
      expect(ordenCreada.discountAmount).toBe(100);
      expect(ordenCreada.discountPercent).toBe(10);
      expect(ordenCreada.total).toBe(900);
      expect(ordenCreada.couponCode).toBe('BIENVENIDO10');
      expect(result.total).toBe(900);
    });

    it('debería incluir el costo de envío en el total de la orden', async () => {
      const saveCalls: any[][] = [];
      mockQueryRunner.manager.save.mockImplementation((data) => {
        saveCalls.push(Array.isArray(data) ? data : [data]);
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      });

      const result = await service.crear({
        items: [{ productId: 1, quantity: 2, price: 100 }],
        userId: 1,
        shippingCost: 350,
      });

      const ordenCreada = saveCalls[0][0];
      expect(ordenCreada.shippingCost).toBe(350);
      // subtotal 200 + envío 350 = 550, igual a lo que cobra el pago
      expect(ordenCreada.total).toBe(550);
      expect(result.total).toBe(550);
    });

    it('debería anular el envío con cupón de envío gratis y descontarlo del total', async () => {
      mockCouponService.validarCupon.mockResolvedValue({
        id: 1,
        code: 'ENVIOGRATIS',
        discountPercent: 10,
        description: null,
        freeShipping: true,
        minOrderAmount: 0,
        perUserLimit: 1,
      });
      const couponQb = crearMockCuponQb(1);
      const usageQb = crearMockCouponUsageQb();
      let qbCallCount = 0;
      mockQueryRunner.manager.createQueryBuilder.mockImplementation(() => {
        qbCallCount++;
        if (qbCallCount === 1) {
          return couponQb;
        }
        return usageQb;
      });

      const saveCalls: any[][] = [];
      mockQueryRunner.manager.save.mockImplementation((data) => {
        saveCalls.push(Array.isArray(data) ? data : [data]);
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      });

      const result = await service.crear({
        items: [{ productId: 1, quantity: 1, price: 1000 }],
        userId: 1,
        couponCode: 'ENVIOGRATIS',
        shippingCost: 350,
      });

      const ordenCreada = saveCalls[0][0];
      expect(ordenCreada.shippingCost).toBe(0);
      // 1000 - 100 de descuento, sin envío porque el cupón lo anula
      expect(ordenCreada.total).toBe(900);
      expect(result.total).toBe(900);
    });

    it('debería rechazar la orden si el cupón es inválido', async () => {
      mockCouponService.validarCupon.mockRejectedValue(
        new BadRequestException('Cupón "EXPIRADO" ha expirado'),
      );

      await expect(
        service.crear({
          items: [{ productId: 1, quantity: 1, price: 100 }],
          userId: 1,
          couponCode: 'EXPIRADO',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockQueryRunner.startTransaction).not.toHaveBeenCalled();
    });

    it('debería ignorar el descuento del cliente si no hay código de cupón', async () => {
      const saveCalls: any[][] = [];
      mockQueryRunner.manager.save.mockImplementation((data) => {
        saveCalls.push(Array.isArray(data) ? data : [data]);
        if (Array.isArray(data)) return data;
        return { id: 1, ...data };
      });

      await service.crear({
        items: [{ productId: 1, quantity: 1, price: 500 }],
        userId: 1,
        discountAmount: 500, // intento de obtener la orden gratis
        discountPercent: 100,
        freeShipping: true,
      });

      const ordenCreada = saveCalls[0][0];
      expect(ordenCreada.discountAmount).toBe(0);
      expect(ordenCreada.discountPercent).toBe(0);
      expect(ordenCreada.freeShipping).toBe(false);
      expect(ordenCreada.total).toBe(500);
      expect(mockCouponService.validarCupon).not.toHaveBeenCalled();
    });

    it('debería hacer rollback si el cupón alcanzó el límite de usos durante la transacción', async () => {
      mockCouponService.validarCupon.mockResolvedValue({
        id: 2,
        code: 'AGOTADO',
        discountPercent: 10,
        description: null,
        freeShipping: false,
        minOrderAmount: 0,
        perUserLimit: 1,
      });
      mockQueryRunner.manager.createQueryBuilder.mockReturnValue(crearMockCuponQb(0));

      await expect(
        service.crear({
          items: [{ productId: 1, quantity: 1, price: 100 }],
          userId: 1,
          couponCode: 'AGOTADO',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).not.toHaveBeenCalled();
    });
  });

  describe('actualizarEstado', () => {
    it('debería actualizar de draft → confirmed', async () => {
      const orden = { id: 1, status: 'draft' };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockOrderRepo.save.mockImplementation(async (o) => o);

      const result = await service.actualizarEstado(1, 'confirmed');
      expect(result.status).toBe('confirmed');
    });

    it('debería actualizar de confirmed → paid', async () => {
      const orden = { id: 1, status: 'confirmed' };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockOrderRepo.save.mockImplementation(async (o) => o);

      const result = await service.actualizarEstado(1, 'paid');
      expect(result.status).toBe('paid');
    });

    it('debería permitir cancelar desde draft', async () => {
      const orden = { id: 1, status: 'draft' };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockOrderRepo.save.mockImplementation(async (o) => o);

      const result = await service.actualizarEstado(1, 'cancelled');
      expect(result.status).toBe('cancelled');
    });

    it('debería delegar paid → shipped al flujo de envío (guía + URL + shippedAt)', async () => {
      const orden = { id: 1, status: 'paid' };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      const enviarOrden = jest
        .spyOn(service, 'enviarOrden')
        .mockResolvedValue({
          id: 1,
          status: 'shipped',
          trackingNumber: 'SP-2026-000042',
          trackingUrl: 'http://localhost:4200/rastreo/SP-2026-000042',
          shippedAt: new Date(),
        } as never);

      const result = await service.actualizarEstado(1, 'shipped');

      expect(enviarOrden).toHaveBeenCalledWith(1, {}, undefined);
      expect(result.status).toBe('shipped');
      expect(result.trackingNumber).toBe('SP-2026-000042');
    });

    it('debería rechazar transición inválida (paid → draft)', async () => {
      const orden = { id: 1, status: 'paid' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      await expect(service.actualizarEstado(1, 'draft')).rejects.toThrow(ConflictException);
    });

    it('debería rechazar transición inválida (cancelled → paid)', async () => {
      const orden = { id: 1, status: 'cancelled' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      await expect(service.actualizarEstado(1, 'paid')).rejects.toThrow(ConflictException);
    });

    it('debería actualizar el estado aunque falle el registro de historial (tabla inexistente)', async () => {
      const orden = { id: 205, status: 'draft' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      // Simular que la tabla order_status_history no existe:
      // manager.save lanza error solo para el historial (tiene fromStatus/toStatus)
      mockQueryRunner.manager.save.mockImplementation(async (data: any) => {
        if (data && data.fromStatus !== undefined) {
          throw new Error('relation "public.order_status_history" does not exist');
        }
        return data;
      });

      // No debe lanzar excepción — el estado se actualiza igual
      const result = await service.actualizarEstado(205, 'cancelled');
      expect(result.status).toBe('cancelled');
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });
  });

  describe('reactivarOrden', () => {
    it('debería pasar una orden cancelled a confirmed', async () => {
      const orden = { id: 300, status: 'cancelled' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      const result = await service.reactivarOrden(300, { userId: 1, userName: 'admin@test' });
      expect(result.status).toBe('confirmed');
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.release).toHaveBeenCalled();
    });

    it('debería pasar una orden legacy pending a confirmed', async () => {
      const orden = { id: 302, status: 'pending' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      const result = await service.reactivarOrden(302);
      expect(result.status).toBe('confirmed');
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });

    it('debería omitir la transición si la orden ya está confirmed', async () => {
      const orden = { id: 303, status: 'confirmed' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      const result = await service.reactivarOrden(303);
      expect(result.status).toBe('confirmed');
      expect(mockQueryRunner.startTransaction).not.toHaveBeenCalled();
    });

    it('debería ser idempotente si la orden ya está pagada', async () => {
      const orden = { id: 304, status: 'paid' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      const result = await service.reactivarOrden(304);
      expect(result.status).toBe('paid');
      expect(mockQueryRunner.startTransaction).not.toHaveBeenCalled();
    });

    it('debería rechazar reactivar una orden no reactivable', async () => {
      const orden = { id: 301, status: 'refunded' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      await expect(service.reactivarOrden(301)).rejects.toThrow(ConflictException);
      expect(mockQueryRunner.startTransaction).not.toHaveBeenCalled();
    });

    it('debería lanzar NotFoundException si la orden no existe', async () => {
      mockOrderRepo.findOne.mockResolvedValue(null);

      await expect(service.reactivarOrden(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('revertirReactivacion', () => {
    it('debería volver al estado original y registrar historial', async () => {
      const orden = { id: 400, status: 'confirmed' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      const result = await service.revertirReactivacion(400, 'pending', { userId: 1, userName: 'admin@test' });
      expect(result.status).toBe('pending');
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });

    it('debería ser no-op si la orden ya está en el estado original', async () => {
      const orden = { id: 401, status: 'pending' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      const result = await service.revertirReactivacion(401, 'pending');
      expect(result.status).toBe('pending');
      expect(mockQueryRunner.startTransaction).not.toHaveBeenCalled();
    });
  });

  describe('enviarOrden', () => {
    it('debería pasar una orden paid a shipped con datos de logística', async () => {
      const orden = { id: 1, status: 'paid', userId: 7, shippingCost: 0 };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockQueryRunner.manager.save.mockImplementation(async (o) => o);

      const result = await service.enviarOrden(1, {
        trackingNumber: 'CUP-123456',
        carrier: 'Correos de Cuba',
        trackingUrl: 'https://rastreo.mensajeria.cu/CUP-123456',
        shippingCost: 50,
      });

      expect(result.status).toBe('shipped');
      expect(result.trackingNumber).toBe('CUP-123456');
      expect(result.carrier).toBe('Correos de Cuba');
      expect(result.trackingUrl).toBe('https://rastreo.mensajeria.cu/CUP-123456');
      expect(result.shippingCost).toBe(50);
      expect(result.shippedAt).toBeInstanceOf(Date);
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();

      // El payload del evento incluye los datos del cliente para la notificación.
      const [, canal, payload] = (mockOutbox.guardarTransaccional as jest.Mock).mock.calls[0];
      expect(canal).toBe('order.shipped');
      expect(payload).toMatchObject({
        orderId: 1,
        trackingNumber: 'CUP-123456',
        trackingUrl: 'https://rastreo.mensajeria.cu/CUP-123456',
        email: 'cliente@test.cu',
        nombre: 'Cliente',
        notificacionesEmail: true,
      });
    });

    it('debería permitir enviar desde confirmed', async () => {
      const orden = { id: 2, status: 'confirmed', userId: 8, shippingCost: 0 };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockQueryRunner.manager.save.mockImplementation(async (o) => o);

      const result = await service.enviarOrden(2, { trackingNumber: 'CUP-2' });
      expect(result.status).toBe('shipped');
    });

    it('debería generar guía propia y URL pública cuando no se envían', async () => {
      const orden = { id: 5, status: 'paid', userId: 7, shippingCost: 0 };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockQueryRunner.manager.save.mockImplementation(async (o) => o);

      const anio = new Date().getFullYear();
      const result = await service.enviarOrden(5, {});

      expect(result.trackingNumber).toBe(`SP-${anio}-000042`);
      expect(result.trackingUrl).toBe(`http://localhost:4200/rastreo/SP-${anio}-000042`);

      const [, , payload] = (mockOutbox.guardarTransaccional as jest.Mock).mock.calls[0];
      expect(payload.trackingNumber).toBe(`SP-${anio}-000042`);
      expect(payload.trackingUrl).toBe(`http://localhost:4200/rastreo/SP-${anio}-000042`);
    });

    it('debería normalizar la guía a mayúsculas y respetar una URL externa', async () => {
      const orden = { id: 6, status: 'paid', userId: 7, shippingCost: 0 };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockQueryRunner.manager.save.mockImplementation(async (o) => o);

      const result = await service.enviarOrden(6, {
        trackingNumber: ' cup-77 ',
        trackingUrl: 'https://rastreo.mensajeria.cu/CUP-77',
      });

      expect(result.trackingNumber).toBe('CUP-77');
      expect(result.trackingUrl).toBe('https://rastreo.mensajeria.cu/CUP-77');
    });

    it('debería rechazar enviar una orden en estado inválido', async () => {
      const orden = { id: 3, status: 'cancelled', shippingCost: 0 };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      await expect(service.enviarOrden(3, { trackingNumber: 'X' })).rejects.toThrow(ConflictException);
    });
  });

  describe('obtenerSeguimientoPublico', () => {
    it('debería devolver sólo estado y fechas, sin datos del cliente', async () => {
      const fechaEnvio = new Date('2026-12-01T10:00:00Z');
      const actualizadoEl = new Date('2026-12-02T08:00:00Z');
      mockOrderRepo.findOne.mockResolvedValue({
        id: 9,
        userId: 77,
        status: 'shipped',
        trackingNumber: 'SP-2026-000007',
        carrier: 'Mensajería propia',
        shippedAt: fechaEnvio,
        deliveredAt: null,
        updatedAt: actualizadoEl,
        direccionEnvio: { calle: 'Falsa 123' },
      });

      const resultado = await service.obtenerSeguimientoPublico(' sp-2026-000007 ');

      expect(mockOrderRepo.findOne).toHaveBeenCalledWith({
        where: { trackingNumber: 'SP-2026-000007' },
      });
      expect(resultado).toEqual({
        codigo: 'SP-2026-000007',
        estado: 'en_camino',
        transportista: 'Mensajería propia',
        fechaEnvio,
        fechaEntrega: null,
        actualizadoEl,
      });
      expect(resultado).not.toHaveProperty('userId');
      expect(resultado).not.toHaveProperty('direccionEnvio');
    });

    it('debería mapear los estados internos al vocabulario público', async () => {
      const estados: Array<[string, string]> = [
        ['paid', 'en_preparacion'],
        ['delivered', 'entregado'],
        ['cancelled', 'cancelado'],
        ['refunded', 'reembolsado'],
      ];

      for (const [interno, publico] of estados) {
        mockOrderRepo.findOne.mockResolvedValue({
          status: interno,
          trackingNumber: 'SP-2026-000008',
          carrier: null,
          shippedAt: null,
          deliveredAt: null,
          updatedAt: new Date(),
        });
        const resultado = await service.obtenerSeguimientoPublico('SP-2026-000008');
        expect(resultado.estado).toBe(publico);
      }
    });

    it('debería devolver 404 si la guía no existe o el formato es inválido', async () => {
      await expect(service.obtenerSeguimientoPublico('../orders')).rejects.toThrow(NotFoundException);
      expect(mockOrderRepo.findOne).not.toHaveBeenCalled();

      mockOrderRepo.findOne.mockResolvedValue(null);
      await expect(service.obtenerSeguimientoPublico('SP-2026-999999')).rejects.toThrow(NotFoundException);
    });
  });

  describe('cancelarOrdenesEstancadas', () => {
    const crearMockQbEstancadas = (ordenes: Array<{ id: number }>) => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(ordenes),
    });

    it('debería usar el reloj de PostgreSQL y no cancelar órdenes con pago completado', async () => {
      const ordenes = [{ id: 246 }, { id: 247 }];
      const qb = crearMockQbEstancadas(ordenes);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);
      mockDataSource.query.mockResolvedValueOnce([{ order_id: 247 }]);
      const actualizarEstado = jest
        .spyOn(service, 'actualizarEstado')
        .mockResolvedValue({} as any);

      await service.cancelarOrdenesEstancadas();

      expect(qb.where).toHaveBeenCalledWith('o.status = :status', { status: 'draft' });
      expect(qb.andWhere).toHaveBeenCalledWith(
        "o.created_at < NOW() - INTERVAL '30 minutes'",
      );
      expect(mockDataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('payments'),
        [[246, 247]],
      );
      expect(actualizarEstado).toHaveBeenCalledTimes(1);
      expect(actualizarEstado).toHaveBeenCalledWith(
        246,
        'cancelled',
        expect.objectContaining({ canal: 'order.cancelled' }),
      );
    });

    it('no debería consultar pagos ni cancelar si no hay órdenes estancadas', async () => {
      const qb = crearMockQbEstancadas([]);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);
      const actualizarEstado = jest.spyOn(service, 'actualizarEstado');

      await service.cancelarOrdenesEstancadas();

      expect(mockDataSource.query).not.toHaveBeenCalled();
      expect(actualizarEstado).not.toHaveBeenCalled();
    });

    it('no debería cancelar ninguna orden si todas tienen pago completado', async () => {
      const qb = crearMockQbEstancadas([{ id: 247 }]);
      mockOrderRepo.createQueryBuilder.mockReturnValue(qb);
      mockDataSource.query.mockResolvedValueOnce([{ order_id: 247 }]);
      const actualizarEstado = jest.spyOn(service, 'actualizarEstado');

      await service.cancelarOrdenesEstancadas();

      expect(actualizarEstado).not.toHaveBeenCalled();
    });
  });

  describe('entregarOrden', () => {
    it('debería pasar una orden shipped a delivered', async () => {
      const orden = { id: 4, status: 'shipped', userId: 9, trackingNumber: 'CUP-9' };
      mockOrderRepo.findOne.mockResolvedValue(orden);
      mockQueryRunner.manager.save.mockImplementation(async (o) => o);

      const result = await service.entregarOrden(4);
      expect(result.status).toBe('delivered');
      expect(result.deliveredAt).toBeInstanceOf(Date);
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();

      const [, canal, payload] = (mockOutbox.guardarTransaccional as jest.Mock).mock.calls[0];
      expect(canal).toBe('order.delivered');
      expect(payload).toMatchObject({
        orderId: 4,
        trackingNumber: 'CUP-9',
        email: 'cliente@test.cu',
        notificacionesEmail: true,
      });
    });

    it('debería rechazar entregar una orden no enviada', async () => {
      const orden = { id: 5, status: 'paid' };
      mockOrderRepo.findOne.mockResolvedValue(orden);

      await expect(service.entregarOrden(5)).rejects.toThrow(ConflictException);
    });
  });
});
