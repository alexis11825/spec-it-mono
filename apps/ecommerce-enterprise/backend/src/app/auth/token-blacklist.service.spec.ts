import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TokenBlacklistService } from './token-blacklist.service';
import { RevokedToken } from './revoked-token.entity';

const mockRepo = {
  findOneBy: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  remove: jest.fn(),
  delete: jest.fn(),
};

describe('TokenBlacklistService', () => {
  let service: TokenBlacklistService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TokenBlacklistService,
        { provide: getRepositoryToken(RevokedToken), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<TokenBlacklistService>(TokenBlacklistService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('revocar', () => {
    it('debe guardar el token si no existe en la lista', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      mockRepo.create.mockImplementation((data) => data);
      mockRepo.save.mockResolvedValueOnce({});

      await service.revocar('token-abc');

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ token: 'token-abc' }),
      );
      expect(mockRepo.save).toHaveBeenCalled();
    });

    it('no debe guardar si el token ya está revocado', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({ token: 'token-abc' });

      await service.revocar('token-abc');

      expect(mockRepo.create).not.toHaveBeenCalled();
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('debe usar expiresAt proporcionado', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      mockRepo.create.mockImplementation((data) => data);
      mockRepo.save.mockResolvedValueOnce({});
      const expires = new Date('2026-12-31');

      await service.revocar('token-xyz', expires);

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ expiresAt: expires }),
      );
    });

    it('debe usar expiresAt por defecto (24h) si no se proporciona', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      mockRepo.create.mockImplementation((data) => data);
      mockRepo.save.mockResolvedValueOnce({});
      const before = Date.now() + 24 * 60 * 60 * 1000 - 1000;

      await service.revocar('token-default');

      const createdArg = mockRepo.create.mock.calls[0][0];
      expect(createdArg.expiresAt.getTime()).toBeGreaterThanOrEqual(before);
    });
  });

  describe('estaRevocado', () => {
    it('debe retornar false si el token no está en la lista', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce(null);
      expect(await service.estaRevocado('no-existe')).toBe(false);
    });

    it('debe retornar true si el token está revocado y no expirado', async () => {
      mockRepo.findOneBy.mockResolvedValueOnce({
        token: 'revoked',
        expiresAt: new Date(Date.now() + 60000),
      });
      expect(await service.estaRevocado('revoked')).toBe(true);
    });

    it('debe eliminar y retornar false si el registro expiró', async () => {
      const expired = { token: 'expired', expiresAt: new Date('2020-01-01') };
      mockRepo.findOneBy.mockResolvedValueOnce(expired);

      expect(await service.estaRevocado('expired')).toBe(false);
      expect(mockRepo.remove).toHaveBeenCalledWith(expired);
    });
  });

  describe('limpiarExpirados', () => {
    it('debe eliminar tokens expirados y retornar cantidad', async () => {
      mockRepo.delete.mockResolvedValueOnce({ affected: 3 });
      const count = await service.limpiarExpirados();
      expect(count).toBe(3);
    });

    it('debe retornar 0 si no hay tokens expirados', async () => {
      mockRepo.delete.mockResolvedValueOnce({ affected: 0 });
      const count = await service.limpiarExpirados();
      expect(count).toBe(0);
    });
  });
});
