import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OutboxService, OutboxDLQEvent } from './outbox.service';
import { RedisService } from '@project/redis';
import { OutboxMensajeEntity } from './outbox-mensaje.entity';

describe('OutboxService', () => {
  let service: OutboxService;
  let redis: jest.Mocked<RedisService>;
  let repo: jest.Mocked<any>;

  beforeEach(async () => {
    const mockRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOneBy: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboxService,
        {
          provide: RedisService,
          useValue: {
            xadd: jest.fn().mockResolvedValue('12345-0'),
          },
        },
        {
          provide: getRepositoryToken(OutboxMensajeEntity),
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<OutboxService>(OutboxService);
    redis = module.get(RedisService);
    repo = module.get(getRepositoryToken(OutboxMensajeEntity));
  });

  describe('guardar', () => {
    it('debe guardar el mensaje y procesarlo', async () => {
      const mensaje = {
        id: expect.any(String),
        canal: 'order.created',
        payload: JSON.stringify({ orderId: 1 }),
        publicado: false,
        deadLettered: false,
        intentos: 0,
      };
      repo.create.mockReturnValue(mensaje);
      repo.save.mockResolvedValue(mensaje);
      repo.find.mockResolvedValue([]);

      const id = await service.guardar('order.created', { orderId: 1 });
      expect(id).toBeDefined();
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ canal: 'order.created' }),
      );
    });
  });

  describe('procesarPendientes', () => {
    it('debe marcar como publicado cuando xadd retorna un ID', async () => {
      const mensaje = {
        id: 'msg-1',
        canal: 'test',
        payload: '{}',
        publicado: false,
        deadLettered: false,
        intentos: 0,
        creadoEn: new Date(),
      };
      repo.find.mockResolvedValue([mensaje]);
      repo.save.mockImplementation((m: any) => Promise.resolve(m));
      redis.xadd.mockResolvedValue('12345-0');

      await service['procesarPendientes']();

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ publicado: true }),
      );
    });

    it('NO debe marcar como publicado cuando xadd retorna null', async () => {
      const mensaje = {
        id: 'msg-2',
        canal: 'test',
        payload: '{}',
        publicado: false,
        deadLettered: false,
        intentos: 0,
        creadoEn: new Date(),
      };
      repo.find.mockResolvedValue([mensaje]);
      repo.save.mockImplementation((m: any) => Promise.resolve(m));
      redis.xadd.mockResolvedValue(null);

      await service['procesarPendientes']();

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ publicado: false, intentos: 1 }),
      );
    });

    it('debe mover a DLQ cuando excede MAX_INTENTOS', async () => {
      const mensaje = {
        id: 'msg-3',
        canal: 'test',
        payload: '{}',
        publicado: false,
        deadLettered: false,
        intentos: 5,
        creadoEn: new Date(),
      };
      repo.find.mockResolvedValue([mensaje]);
      repo.save.mockImplementation((m: any) => Promise.resolve(m));

      await service['procesarPendientes']();

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ deadLettered: true }),
      );
    });
  });

  describe('onDLQ', () => {
    it('debe invocar el callback cuando un mensaje va a DLQ', (done) => {
      const dlqEvent: OutboxDLQEvent = {
        id: 'msg-dlq',
        canal: 'test',
        payload: '{}',
        intentos: 5,
        creadoEn: new Date(),
        deadLetteredEn: new Date(),
      };

      service.onDLQ((event) => {
        expect(event.id).toBe('msg-dlq');
        expect(event.canal).toBe('test');
        done();
      });

      // Emit manually to test
      service['emitter'].emit('dlq', dlqEvent);
    });
  });

  describe('reintentarDeadLettered', () => {
    it('debe reencolar un mensaje DLQ', async () => {
      const mensaje = {
        id: 'msg-retry',
        deadLettered: true,
        deadLetteredEn: new Date(),
        ultimoError: 'fallo previo',
        intentos: 5,
      };
      repo.findOneBy.mockResolvedValue(mensaje);
      repo.save.mockImplementation((m: any) => Promise.resolve(m));

      const result = await service.reintentarDeadLettered('msg-retry');
      expect(result).toBe(true);
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          deadLettered: false,
          deadLetteredEn: null,
          ultimoError: null,
          intentos: 0,
        }),
      );
    });

    it('debe retornar false si el mensaje no existe o no está en DLQ', async () => {
      repo.findOneBy.mockResolvedValue(null);
      const result = await service.reintentarDeadLettered('nonexistent');
      expect(result).toBe(false);
    });
  });
});
