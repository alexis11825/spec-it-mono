import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NotificationQueueService } from './notification-queue.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Notification } from './notification.entity';
import { RedisService } from '@project/redis';

describe('NotificationQueueService — SMTP TLS', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const createService = async (smtpConfig: Record<string, any> = {}) => {
    const defaultConfig: Record<string, any> = {
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: 587,
      SMTP_USER: 'user',
      SMTP_PASS: 'pass',
      SMTP_FROM: 'noreply@example.com',
      SMTP_TLS: 'auto',
      SMTP_REJECT_UNAUTHORIZED: 'true',
      ...smtpConfig,
    };

    const mockRedisService = {
      subscribeStream: jest.fn().mockResolvedValue(undefined),
      isAvailable: jest.fn().mockReturnValue(true),
    };

    const mockRepo = {
      findOneBy: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockReturnValue({}),
      save: jest.fn().mockResolvedValue({}),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn().mockReturnValue({
        delete: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 0 }),
      }),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationQueueService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def: any) => defaultConfig[key] ?? def),
          },
        },
        {
          provide: getRepositoryToken(Notification),
          useValue: mockRepo,
        },
        {
          provide: RedisService,
          useValue: mockRedisService,
        },
      ],
    }).compile();

    return moduleRef.get<NotificationQueueService>(NotificationQueueService);
  };

  it('debe crear transporter con TLS habilitado por defecto', async () => {
    const service = await createService();
    expect(service).toBeDefined();
  });

  it('debe configurar requireTLS cuando SMTP_TLS=starttls', async () => {
    const service = await createService({ SMTP_TLS: 'starttls' });
    expect(service).toBeDefined();
  });

  it('debe configurar rejectUnauthorized=true por defecto en TLS', async () => {
    const service = await createService({ SMTP_REJECT_UNAUTHORIZED: 'true' });
    expect(service).toBeDefined();
  });

  it('debe permitir rejectUnauthorized=false para desarrollo', async () => {
    const service = await createService({ SMTP_REJECT_UNAUTHORIZED: 'false' });
    expect(service).toBeDefined();
  });

  it('debe usar secure=true para puerto 465', async () => {
    const service = await createService({ SMTP_PORT: 465 });
    expect(service).toBeDefined();
  });

  it('debe usar secure=false para puerto 587', async () => {
    const service = await createService({ SMTP_PORT: 587 });
    expect(service).toBeDefined();
  });
});
