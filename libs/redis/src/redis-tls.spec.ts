import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RedisService } from './redis.service';

jest.mock('ioredis');

describe('RedisService — TLS', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let mockRedisClient: any;
  let mockRedisSubscriber: any;

  beforeEach(() => {
    originalEnv = { ...process.env };
    (Redis as unknown as jest.Mock).mockClear();
    mockRedisClient = {
      on: jest.fn(),
      ping: jest.fn().mockResolvedValue('PONG'),
      quit: jest.fn().mockResolvedValue('OK'),
    };
    mockRedisSubscriber = {
      ...mockRedisClient,
      connect: jest.fn().mockResolvedValue(undefined),
    };
    let instanceCount = 0;
    (Redis as unknown as jest.Mock).mockImplementation(() => {
      instanceCount++;
      return instanceCount === 1 ? mockRedisClient : mockRedisSubscriber;
    });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const createService = async (redisConfig: Record<string, any> = {}) => {
    const defaultConfig: Record<string, any> = {
      REDIS_HOST: 'localhost',
      REDIS_PORT: 6379,
      REDIS_PASSWORD: 'testpass',
      NODE_ENV: 'test',
      REDIS_TLS: 'false',
      REDIS_REJECT_UNAUTHORIZED: 'true',
      ...redisConfig,
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        RedisService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def: any) => defaultConfig[key] ?? def),
          },
        },
      ],
    }).compile();

    return moduleRef.get<RedisService>(RedisService);
  };

  it('debe crear servicio sin TLS por defecto', async () => {
    const service = await createService();
    expect(service).toBeDefined();
  });

  it('debe crear servicio con TLS cuando REDIS_TLS=true', async () => {
    const service = await createService({ REDIS_TLS: 'true' });
    expect(service).toBeDefined();

    const firstCallOptions = (Redis as unknown as jest.Mock).mock.calls[0][0];
    expect(firstCallOptions.tls).toBeDefined();
    expect(firstCallOptions.tls.rejectUnauthorized).toBe(true);
  });

  it('debe pasar rejectUnauthorized=true por defecto en TLS', async () => {
    const service = await createService({ REDIS_TLS: 'true' });
    const firstCallOptions = (Redis as unknown as jest.Mock).mock.calls[0][0];
    expect(firstCallOptions.tls.rejectUnauthorized).toBe(true);
  });

  it('debe pasar rejectUnauthorized=false en desarrollo si se configura', async () => {
    const service = await createService({
      REDIS_TLS: 'true',
      REDIS_REJECT_UNAUTHORIZED: 'false',
      NODE_ENV: 'development',
    });
    const firstCallOptions = (Redis as unknown as jest.Mock).mock.calls[0][0];
    expect(firstCallOptions.tls.rejectUnauthorized).toBe(false);
  });

  it('debe lanzar error si REDIS_REJECT_UNAUTHORIZED=false en producción', async () => {
    await expect(
      createService({
        REDIS_TLS: 'true',
        REDIS_REJECT_UNAUTHORIZED: 'false',
        NODE_ENV: 'production',
        REDIS_PASSWORD: 'prodpass',
      }),
    ).rejects.toThrow('REDIS_REJECT_UNAUTHORIZED no puede ser false en producción');
  });

  it('no debe incluir tls en opciones si REDIS_TLS=false', async () => {
    const service = await createService({ REDIS_TLS: 'false' });
    const firstCallOptions = (Redis as unknown as jest.Mock).mock.calls[0][0];
    expect(firstCallOptions.tls).toBeUndefined();
  });
});
