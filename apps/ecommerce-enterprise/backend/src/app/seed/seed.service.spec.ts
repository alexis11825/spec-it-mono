import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SeedService } from './seed.service';
import { User } from '../users/user.entity';

const mockRepo = { count: jest.fn(), create: jest.fn(), save: jest.fn() };

describe('SeedService', () => {
  let service: SeedService;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.SEED_USER_PASSWORD = 'test-password';
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeedService,
        { provide: getRepositoryToken(User), useValue: mockRepo },
      ],
    }).compile();
    service = module.get<SeedService>(SeedService);
  });

  afterEach(() => {
    delete process.env.NODE_ENV;
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  it('debe lanzar error en producción', async () => {
    process.env.NODE_ENV = 'production';
    await expect(service.onModuleInit()).rejects.toThrow('SeedService no debe ejecutarse en entorno de producción');
  });

  it('debe saltar seed si ya existen usuarios', async () => {
    process.env.NODE_ENV = 'development';
    mockRepo.count.mockResolvedValueOnce(5);
    await service.onModuleInit();
    expect(mockRepo.create).not.toHaveBeenCalled();
  });

  it('debe crear usuarios si la tabla está vacía', async () => {
    process.env.NODE_ENV = 'development';
    mockRepo.count.mockResolvedValueOnce(0);
    mockRepo.create.mockImplementation((d) => d);
    mockRepo.save.mockResolvedValueOnce([]);
    await service.onModuleInit();
    expect(mockRepo.create).toHaveBeenCalledTimes(3);
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'admin@tienda.com', emailVerificado: true, mfaEnabled: true }),
    );
    expect(mockRepo.save).toHaveBeenCalled();
  });
});
