import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import CircuitBreaker from 'opossum';
import { RedisService } from './redis.service';

jest.mock('ioredis');
jest.mock('opossum');

describe('RedisService', () => {
  let service: RedisService;
  let mockRedisClient: any;
  let mockRedisSubscriber: any;

  beforeEach(async () => {
    mockRedisClient = {
      on: jest.fn(),
      ping: jest.fn().mockResolvedValue('PONG'),
      get: jest.fn().mockResolvedValue('value'),
      set: jest.fn().mockResolvedValue('OK'),
      setex: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      exists: jest.fn().mockResolvedValue(1),
      scan: jest.fn().mockResolvedValue(['0', ['key1']]),
      xadd: jest.fn().mockResolvedValue('123-0'),
      xgroup: jest.fn().mockResolvedValue('OK'),
      xreadgroup: jest.fn().mockResolvedValue(null),
      xack: jest.fn().mockResolvedValue(1),
      xautoclaim: jest.fn().mockResolvedValue(['0-0', []]),
      publish: jest.fn().mockResolvedValue(1),
      quit: jest.fn().mockResolvedValue('OK'),
    };

    mockRedisSubscriber = {
      ...mockRedisClient,
      connect: jest.fn().mockResolvedValue(undefined),
      subscribe: jest.fn().mockResolvedValue(undefined),
      unsubscribe: jest.fn().mockResolvedValue(undefined),
    };

    // Mock ioredis constructor
    (Redis as unknown as jest.Mock).mockImplementation(() => {
      return mockRedisClient; // Por defecto retorna el cliente, luego el subscriber
    });
    
    // Como el servicio crea dos instancias, ajustamos el mock
    let instanceCount = 0;
    (Redis as unknown as jest.Mock).mockImplementation(() => {
      instanceCount++;
      return instanceCount === 1 ? mockRedisClient : mockRedisSubscriber;
    });

    // Mock Opossum CircuitBreaker
    (CircuitBreaker as unknown as jest.Mock).mockImplementation((fn) => {
      return {
        fire: jest.fn().mockImplementation(async (...args) => fn(...args)),
        on: jest.fn(),
        opened: false,
        fallback: jest.fn(),
      };
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        RedisService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def: any) => {
              const config = {
                REDIS_HOST: 'localhost',
                REDIS_PORT: 6379,
                REDIS_PASSWORD: '',
                NODE_ENV: 'development',
              };
              return config[key] ?? def;
            }),
          },
        },
      ],
    }).compile();

    service = moduleRef.get<RedisService>(RedisService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  it('onModuleInit debería conectar y hacer ping', async () => {
    await service.onModuleInit();
    expect(mockRedisClient.ping).toHaveBeenCalled();
    expect(mockRedisSubscriber.connect).toHaveBeenCalled();
    expect(service.isAvailable()).toBe(true);
  });

  it('get y set deberían llamar a los métodos de redis', async () => {
    await service.onModuleInit();

    const val = await service.get('mykey');
    expect(val).toBe('value');
    expect(mockRedisClient.get).toHaveBeenCalledWith('mykey');

    await service.set('mykey', 'myval', 60);
    expect(mockRedisClient.setex).toHaveBeenCalledWith('mykey', 60, 'myval');
  });

  it('setNx debería usar SET con NX y EX (lock atómico)', async () => {
    await service.onModuleInit();

    const adquirido = await service.setNx('lock:key', '1', 60);

    expect(adquirido).toBe(true);
    expect(mockRedisClient.set).toHaveBeenCalledWith('lock:key', '1', 'EX', 60, 'NX');
  });

  it('setNx debería retornar false si el lock ya existe', async () => {
    mockRedisClient.set.mockResolvedValueOnce(null);
    await service.onModuleInit();

    const adquirido = await service.setNx('lock:key', '1', 60);

    expect(adquirido).toBe(false);
  });

  it('setNx debería retornar true (fail-open) si Redis falla', async () => {
    mockRedisClient.set.mockRejectedValueOnce(new Error('redis down'));
    await service.onModuleInit();

    const adquirido = await service.setNx('lock:key', '1', 60);

    expect(adquirido).toBe(true);
  });

  it('getStrict debería propagar el error de Redis en lugar de devolver null', async () => {
    mockRedisClient.get.mockRejectedValueOnce(new Error('redis down'));
    await service.onModuleInit();

    await expect(service.getStrict('lock:key')).rejects.toThrow('redis down');
  });

  it('getStrict debería devolver el valor cuando Redis responde', async () => {
    await service.onModuleInit();

    const val = await service.getStrict('mykey');

    expect(val).toBe('value');
    expect(mockRedisClient.get).toHaveBeenCalledWith('mykey');
  });

  it('setNxStrict debería usar SET con NX y EX sin asumir el lock ante error', async () => {
    await service.onModuleInit();

    await expect(service.setNxStrict('lock:key', '1', 60)).resolves.toBe(true);
    expect(mockRedisClient.set).toHaveBeenCalledWith('lock:key', '1', 'EX', 60, 'NX');

    mockRedisClient.set.mockRejectedValueOnce(new Error('redis down'));
    await expect(service.setNxStrict('lock:key', '1', 60)).rejects.toThrow('redis down');
  });

  it('createConsumerGroup debería ignorar el error BUSYGROUP', async () => {
    const err = new Error('BUSYGROUP Consumer Group name already exists');
    mockRedisClient.xgroup.mockRejectedValueOnce(err);

    await service.onModuleInit();
    const result = await service.createConsumerGroup('mystream', 'mygroup');
    
    expect(result).toBe(true);
  });

  it('readGroup debería parsear los mensajes correctamente', async () => {
    mockRedisClient.xreadgroup.mockResolvedValueOnce([
      ['mystream', [['123-0', ['payload', '{"data":"test"}']]]],
    ]);

    await service.onModuleInit();
    const messages = await service.readGroup('mystream', 'mygroup', 'consumer1', 10, 0);

    expect(messages).toEqual([{ id: '123-0', payload: '{"data":"test"}' }]);
  });

  it('subscribeStream debería procesar mensajes y hacer ack', async () => {
    jest.useFakeTimers();
    
    const handler = jest.fn().mockResolvedValue(undefined);
    mockRedisClient.xreadgroup.mockResolvedValueOnce([
      ['mystream', [['123-0', ['payload', '{"data":"test"}']]]],
    ]);

    await service.onModuleInit();
    await service.subscribeStream('mystream', 'mygroup', handler, { pollIntervalMs: 1000 });

    // Avanzar el tiempo para que se ejecute el setInterval
    jest.advanceTimersByTime(1000);

    // Esperar que se resuelvan los microtasks de la cadena asíncrona
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
    }

    expect(handler).toHaveBeenCalledWith({ id: '123-0', payload: '{"data":"test"}' });
    expect(mockRedisClient.xack).toHaveBeenCalledWith('mystream', 'mygroup', '123-0');
    
    jest.useRealTimers();
  });

  it('debería lanzar error si NODE_ENV=production y no hay REDIS_PASSWORD', async () => {
    // El error se lanza en el constructor, es decir, durante compile()
    await expect(
      Test.createTestingModule({
        providers: [
          RedisService,
          {
            provide: ConfigService,
            useValue: {
              get: jest.fn((key: string, def: any) => {
                const config = { REDIS_HOST: 'localhost', REDIS_PORT: 6379, REDIS_PASSWORD: '', NODE_ENV: 'production' };
                return config[key] ?? def;
              }),
            },
          },
        ],
      }).compile(),
    ).rejects.toThrow('REDIS_PASSWORD es obligatoria en producción');
  });
});