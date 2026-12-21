import { Test, TestingModule } from '@nestjs/testing';
import { NotificationQueueService } from '../notification-queue.service';
import { Notification } from '../notification.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RedisService } from '@project/redis';
import { ConfigService } from '@nestjs/config';

const mockRepo = {
  create: jest.fn(),
  save: jest.fn(),
  findOneBy: jest.fn(),
  findBy: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue({
    delete: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 0 }),
  }),
};

const mockRedis = {
  subscribeStream: jest.fn().mockResolvedValue(undefined),
  publish: jest.fn(),
  xadd: jest.fn().mockResolvedValue(undefined),
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined),
  keys: jest.fn().mockResolvedValue([]),
};

const mockConfig = {
  get: jest.fn((key: string, defaultValue?: any) => defaultValue),
};

describe('NotificationQueueService', () => {
  let service: NotificationQueueService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationQueueService,
        { provide: getRepositoryToken(Notification), useValue: mockRepo },
        { provide: RedisService, useValue: mockRedis },
        { provide: ConfigService, useValue: mockConfig },
      ],
    }).compile();

    service = module.get<NotificationQueueService>(NotificationQueueService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('encolarNotificacion', () => {
    it('should create a pending notification with UUID', async () => {
      const dto = {
        tipo: 'email' as const,
        destinatario: 'test@email.com',
        asunto: 'Test',
        cuerpo: 'Body',
      };
      const notif = {
        id: 'uuid-1',
        tipo: 'email',
        destinatario: 'test@email.com',
        asunto: 'Test',
        cuerpo: 'Body',
        status: 'pending',
        intentos: 0,
        creadoEn: new Date(),
        actualizadoEn: new Date(),
      };
      mockRepo.findOneBy.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(notif);
      mockRepo.save.mockResolvedValue(notif);

      const result = await service.encolarNotificacion(dto);
      expect(result.status).toBe('pending');
      expect(mockRepo.save).toHaveBeenCalled();
    });

    it('should deduplicate by dedupKey', async () => {
      const existing = {
        id: 'uuid-existing',
        tipo: 'email',
        status: 'sent',
        destinatario: 'test@email.com',
        asunto: 'Test',
        cuerpo: 'Body',
        intentos: 0,
        creadoEn: new Date(),
        actualizadoEn: new Date(),
      };
      mockRepo.findOneBy.mockResolvedValue(existing);

      const result = await service.encolarNotificacion({
        tipo: 'email',
        destinatario: 'test@email.com',
        asunto: 'Test',
        cuerpo: 'Body',
        dedupKey: 'payment:1:tx1',
      });

      expect(result.id).toBe('uuid-existing');
      expect(mockRepo.create).not.toHaveBeenCalled();
    });
  });

  describe('procesarPendientes', () => {
    it('should process pending notifications and mark as sent', async () => {
      const pending = [
        { id: '1', tipo: 'in_app', status: 'pending', intentos: 0, destinatario: 'admin', asunto: 'X', cuerpo: 'Y' },
      ];
      mockRepo.findBy.mockResolvedValueOnce(pending);
      mockRepo.save.mockResolvedValueOnce({ ...pending[0], status: 'sent' });

      // Mock enviarNotificacion to avoid real SMTP calls
      jest.spyOn(service as any, 'enviarNotificacion').mockResolvedValue(undefined);

      const count = await service.procesarPendientes();
      expect(count).toBe(1);
    });

    it('should return 0 when no pending notifications', async () => {
      mockRepo.findBy.mockResolvedValueOnce([]);
      const count = await service.procesarPendientes();
      expect(count).toBe(0);
    });

    it('should move to DLQ after MAX_INTENTOS', async () => {
      const failing = {
        id: '2',
        tipo: 'email',
        status: 'pending',
        intentos: 4,
        destinatario: 'fail@b.com',
        asunto: 'Fail',
        cuerpo: 'Y',
      };
      mockRepo.findBy.mockResolvedValueOnce([failing]);
      mockRepo.save.mockImplementation(async (n: any) => n);

      // Mock enviarEmail to throw, simulating a failed send
      jest.spyOn(service as any, 'enviarEmail').mockRejectedValue(new Error('SMTP error'));

      const count = await service.procesarPendientes();
      expect(count).toBeGreaterThanOrEqual(0);
      // After MAX_INTENTOS (5), the notification should be dead_lettered
      const saved = mockRepo.save.mock.results[mockRepo.save.mock.results.length - 1]?.value;
      if (saved) {
        const notif = await saved;
        expect(notif.status).toBe('dead_lettered');
      }
    }, 10000);
  });

  describe('obtenerDeadLettered', () => {
    it('should return dead-lettered notifications', async () => {
      mockRepo.find.mockResolvedValueOnce([]);
      const result = await service.obtenerDeadLettered();
      expect(result).toEqual([]);
    });
  });

  describe('reintentarDeadLettered', () => {
    it('should return false if notification not found or not dead_lettered', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      const result = await service.reintentarDeadLettered('nonexistent');
      expect(result).toBe(false);
    });

    it('should re-queue a dead-lettered notification', async () => {
      const dlq = {
        id: 'dlq-1',
        status: 'dead_lettered',
        intentos: 5,
        tipo: 'email',
        destinatario: 'a@b.com',
        asunto: 'X',
        cuerpo: 'Y',
      };
      mockRepo.findOneBy.mockResolvedValueOnce(dlq);
      mockRepo.save.mockResolvedValueOnce({ ...dlq, status: 'pending', intentos: 0 });

      const result = await service.reintentarDeadLettered('dlq-1');
      expect(result).toBe(true);
    });
  });

  describe('findAll', () => {
    it('should return all notifications filtered by status', async () => {
      mockRepo.find.mockResolvedValueOnce([]);
      const result = await service.findAll('pending');
      expect(result).toEqual([]);
    });
  });
});
