// notification-queue.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Notification, NotificationStatus, NotificationType } from './notification.entity';
import { NotificationQueueService } from './notification-queue.service';
import { RedisService, EventChannels, StreamMessage } from '@project/redis';
import { CrearNotificacionDto } from './dto/crear-notificacion.dto';

// Mock de nodemailer
jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'test-message-id' }),
    verify: jest.fn().mockResolvedValue(true),
  }),
}));

describe('NotificationQueueService', () => {
  let service: NotificationQueueService;
  let notifRepo: jest.Mocked<any>;
  let redisService: jest.Mocked<RedisService>;
  let configService: jest.Mocked<ConfigService>;

  beforeEach(async () => {
    const repoMock = {
      findOneBy: jest.fn(),
      findBy: jest.fn(),
      find: jest.fn(),
      create: jest.fn((entity) => entity), // Simula la creación retornando la misma entidad
      save: jest.fn(),
      createQueryBuilder: jest.fn(() => ({
        delete: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 1 }),
      })),
    };

    const redisMock = {
      subscribeStream: jest.fn().mockResolvedValue(undefined),
    };

    const configMock = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === 'SMTP_HOST') return 'smtp.test.com';
        if (key === 'SMTP_PORT') return 587;
        if (key === 'SMTP_USER') return 'user@test.com';
        if (key === 'SMTP_PASS') return 'password';
        if (key === 'SMTP_FROM') return 'noreply@test.com';
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationQueueService,
        { provide: getRepositoryToken(Notification), useValue: repoMock },
        { provide: RedisService, useValue: redisMock },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    service = module.get<NotificationQueueService>(NotificationQueueService);
    notifRepo = module.get(getRepositoryToken(Notification));
    redisService = module.get(RedisService);
    configService = module.get(ConfigService);

    // Limpiar mocks de repositorio/redis antes de cada prueba (NO resetAllMocks para no matar el mock de nodemailer)
    notifRepo.findOneBy?.mockClear?.();
    notifRepo.findBy?.mockClear?.();
    notifRepo.find?.mockClear?.();
    notifRepo.create?.mockClear?.();
    notifRepo.save?.mockClear?.();
    notifRepo.createQueryBuilder?.mockClear?.();
    redisService.subscribeStream?.mockClear?.();
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('onModuleInit', () => {
    it('debería suscribirse a los streams de Redis', async () => {
      await service.onModuleInit();

      expect(redisService.subscribeStream).toHaveBeenCalledTimes(7);
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.PAYMENT_COMPLETED,
        'notification-service',
        expect.any(Function)
      );
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.ORDER_PAID,
        'notification-service',
        expect.any(Function)
      );
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.INVENTORY_FAILED,
        'notification-service',
        expect.any(Function)
      );
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.USER_REGISTERED,
        'notification-service',
        expect.any(Function)
      );
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.USER_INVITED,
        'notification-service',
        expect.any(Function)
      );
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.ORDER_SHIPPED,
        'notification-service',
        expect.any(Function)
      );
      expect(redisService.subscribeStream).toHaveBeenCalledWith(
        EventChannels.ORDER_DELIVERED,
        'notification-service',
        expect.any(Function)
      );
    });
  });

  describe('handlers de envío/entrega', () => {
    const mensaje = (payload: Record<string, unknown>): StreamMessage =>
      ({ payload: JSON.stringify(payload) }) as StreamMessage;

    it('debería encolar el email cuando la orden se envía', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderShipped(
        mensaje({
          orderId: 15,
          email: 'cliente@test.cu',
          nombre: 'Ana',
          carrier: 'Mensajería Cuba',
          trackingNumber: 'G-15',
          trackingUrl: 'https://rastreo.cu/G-15',
          notificacionesEmail: true,
        }),
      );

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'email',
          destinatario: 'cliente@test.cu',
          asunto: expect.stringContaining('#15'),
          dedupKey: 'order_shipped:15',
        }),
      );
      expect(spy.mock.calls[0][0].cuerpo).toContain('G-15');
      expect(spy.mock.calls[0][0].cuerpo).toContain('https://rastreo.cu/G-15');
    });

    it('no debería encolar si el cliente desactivó las notificaciones', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderShipped(
        mensaje({ orderId: 16, email: 'cliente@test.cu', notificacionesEmail: false }),
      );
      await (service as any).handleOrderDelivered(
        mensaje({ orderId: 16, email: 'cliente@test.cu', notificacionesEmail: false }),
      );

      expect(spy).not.toHaveBeenCalled();
    });

    it('no debería encolar si el evento no trae email', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderDelivered(mensaje({ orderId: 17 }));

      expect(spy).not.toHaveBeenCalled();
    });

    it('debería encolar el email cuando la orden se entrega', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderDelivered(
        mensaje({ orderId: 18, email: 'cliente@test.cu', nombre: 'Luis', notificacionesEmail: true }),
      );

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'email',
          destinatario: 'cliente@test.cu',
          asunto: expect.stringContaining('#18'),
          dedupKey: 'order_delivered:18',
        }),
      );
    });

    it('no debería enviar el email de pago sin destinatario', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handlePaymentCompleted(mensaje({ orderId: 19, transactionId: 'tx-1' }));

      expect(spy).not.toHaveBeenCalled();
    });

    it('debería encolar la confirmación de pago por email al cliente', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderPaid(
        mensaje({ orderId: 20, email: 'cliente@test.cu', nombre: 'Ana', notificacionesEmail: true }),
      );

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'email',
          destinatario: 'cliente@test.cu',
          asunto: expect.stringContaining('#20'),
          dedupKey: 'order_paid_email:20',
        }),
      );
    });

    it('no debería encolar el email al cliente si desactivó las notificaciones (pero sí el aviso al admin)', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderPaid(
        mensaje({ orderId: 21, email: 'cliente@test.cu', notificacionesEmail: false }),
      );

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'in_app', destinatario: 'admin' }),
      );
    });

    it('no debería encolar nada del order.paid si el evento no trae email', async () => {
      const spy = jest.spyOn(service, 'encolarNotificacion').mockResolvedValue({} as any);

      await (service as any).handleOrderPaid(mensaje({ orderId: 22 }));

      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('encolarNotificacion', () => {
    const dto: CrearNotificacionDto = {
      tipo: 'email',
      destinatario: 'test@test.com',
      asunto: 'Test',
      cuerpo: 'Cuerpo de prueba',
      dedupKey: 'key-123',
    };

    it('debería crear y guardar una notificación nueva', async () => {
      notifRepo.findOneBy.mockResolvedValue(null); // No existe
      notifRepo.save.mockResolvedValue({ ...dto, id: '1', status: 'pending', intentos: 0 });

      const result = await service.encolarNotificacion(dto);

      expect(notifRepo.findOneBy).toHaveBeenCalledWith({ dedupKey: 'key-123' });
      expect(notifRepo.create).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending', intentos: 0 }));
      expect(notifRepo.save).toHaveBeenCalled();
      expect(result.status).toBe('pending');
    });

    it('debería ignorar la creación si la dedupKey ya existe', async () => {
      const existingNotif = { id: 'existing-id', ...dto, status: 'sent' };
      notifRepo.findOneBy.mockResolvedValue(existingNotif);

      const result = await service.encolarNotificacion(dto);

      expect(notifRepo.findOneBy).toHaveBeenCalledWith({ dedupKey: 'key-123' });
      expect(notifRepo.create).not.toHaveBeenCalled();
      expect(notifRepo.save).not.toHaveBeenCalled();
      expect(result.id).toBe('existing-id');
    });
  });

  describe('procesarPendientes (Cron)', () => {
    it('debería retornar 0 si no hay notificaciones pendientes', async () => {
      notifRepo.findBy.mockResolvedValue([]);
      const result = await service.procesarPendientes();
      expect(result).toBe(0);
    });

    it('debería procesar y marcar como "sent" si el envío es exitoso', async () => {
      const notif = { id: '1', tipo: 'in_app', status: 'pending', intentos: 0, destinatario: 'admin', asunto: 'A', cuerpo: 'B', enviadoEn: undefined, deadLetteredEn: undefined, error: undefined };
      notifRepo.findBy.mockResolvedValue([notif]);

      const result = await service.procesarPendientes();

      expect(result).toBe(1);
      expect(notif.status).toBe('sent');
      expect(notif.enviadoEn).toBeInstanceOf(Date);
      expect(notifRepo.save).toHaveBeenCalledWith(notif);
    });

    it('debería marcar como "dead_lettered" si se alcanza el máximo de intentos', async () => {
      const notif = { id: '1', tipo: 'email', status: 'pending', intentos: 4, destinatario: 'admin', asunto: 'A', cuerpo: 'B', enviadoEn: undefined, deadLetteredEn: undefined, error: undefined };
      notifRepo.findBy.mockResolvedValue([notif]);

      // Forzar error en el envío de email para que falle y pase a dead_lettered
      const transporter = nodemailer.createTransport();
      (transporter.sendMail as jest.Mock).mockRejectedValueOnce(new Error('SMTP down'));

      const result = await service.procesarPendientes();

      expect(result).toBe(0);
      expect(notif.status).toBe('dead_lettered');
      expect(notif.deadLetteredEn).toBeInstanceOf(Date);
      expect(notif.intentos).toBe(5);
    });

    it('debería marcar como "failed" si el envío falla pero no alcanza el máximo de intentos', async () => {
      const notif = { id: '1', tipo: 'email', status: 'pending', intentos: 1, destinatario: 'admin', asunto: 'A', cuerpo: 'B', enviadoEn: undefined, deadLetteredEn: undefined, error: undefined };
      notifRepo.findBy.mockResolvedValue([notif]);
      
      // Forzar error en el envío de email
      const transporter = nodemailer.createTransport();
      (transporter.sendMail as jest.Mock).mockRejectedValueOnce(new Error('SMTP Error'));

      const result = await service.procesarPendientes();

      expect(result).toBe(0);
      expect(notif.status).toBe('failed');
      expect(notif.intentos).toBe(2);
      expect(notif.error).toBe('SMTP Error');
    });
  });

  describe('reintentarFallidas (Cron)', () => {
    it('debería retornar 0 si no hay notificaciones fallidas', async () => {
      notifRepo.findBy.mockResolvedValue([]);
      const result = await service.reintentarFallidas();
      expect(result).toBe(0);
    });

    it('debería reencolar notificaciones fallidas cambiando el estado a "pending"', async () => {
      const notif = { id: '1', status: 'failed', intentos: 2, deadLetteredEn: undefined };
      notifRepo.findBy.mockResolvedValue([notif]);

      const result = await service.reintentarFallidas();

      expect(result).toBe(1);
      expect(notif.status).toBe('pending');
      expect(notifRepo.save).toHaveBeenCalledWith(notif);
    });

    it('debería mover a DLQ si los intentos son iguales o mayores al máximo', async () => {
      const notif = { id: '1', status: 'failed', intentos: 5, deadLetteredEn: undefined };
      notifRepo.findBy.mockResolvedValue([notif]);

      const result = await service.reintentarFallidas();

      expect(result).toBe(0);
      expect(notif.status).toBe('dead_lettered');
      expect(notif.deadLetteredEn).toBeInstanceOf(Date);
    });
  });

  describe('Consultas', () => {
    it('findAll debería retornar notificaciones mapeadas', async () => {
      const entities = [{ id: '1', tipo: 'email', status: 'sent' }];
      notifRepo.find.mockResolvedValue(entities);

      const result = await service.findAll();
      expect(result.length).toBe(1);
      expect(result[0].id).toBe('1');
    });

    it('findById debería retornar null si no existe', async () => {
      notifRepo.findOneBy.mockResolvedValue(null);
      const result = await service.findById('no-id');
      expect(result).toBeNull();
    });
  });

  describe('Dead Letter Queue', () => {
    it('obtenerDeadLettered debería retornar entidades DLQ', async () => {
      const entities = [{ id: '1', status: 'dead_lettered', deadLetteredEn: new Date() }];
      notifRepo.find.mockResolvedValue(entities);

      const result = await service.obtenerDeadLettered();
      expect(result.length).toBe(1);
      expect(notifRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'dead_lettered' } }));
    });

    it('reintentarDeadLettered debería retornar false si no existe o no está en DLQ', async () => {
      notifRepo.findOneBy.mockResolvedValue(null);
      const result = await service.reintentarDeadLettered('no-id');
      expect(result).toBe(false);
    });

    it('reintentarDeadLettered debería resetear la notificación y ponerla en pending', async () => {
      const notif = { id: '1', status: 'dead_lettered', intentos: 5, error: 'err', deadLetteredEn: new Date() };
      notifRepo.findOneBy.mockResolvedValue(notif);

      const result = await service.reintentarDeadLettered('1');

      expect(result).toBe(true);
      expect(notif.status).toBe('pending');
      expect(notif.intentos).toBe(0);
      expect(notif.error).toBeUndefined();
      expect(notif.deadLetteredEn).toBeUndefined();
      expect(notifRepo.save).toHaveBeenCalledWith(notif);
    });
  });

  describe('cleanupOldNotifications (Cron)', () => {
    it('debería ejecutar el query builder para eliminar notificaciones viejas', async () => {
      await service.cleanupOldNotifications();

      // Service calls createQueryBuilder twice (sent > 7 days + dead_lettered > 30 days)
      expect(notifRepo.createQueryBuilder).toHaveBeenCalledTimes(2);
    });
  });
});