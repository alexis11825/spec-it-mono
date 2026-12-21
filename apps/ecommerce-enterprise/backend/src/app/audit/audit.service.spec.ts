import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditService } from './audit.service';
import { EventoAuditoriaEntity } from './evento-auditoria.entity';

const mockQb = {
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
};

const mockRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQb),
};

describe('AuditService', () => {
  let service: AuditService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQb.getMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        { provide: getRepositoryToken(EventoAuditoriaEntity), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('registrar', () => {
    it('debe crear y guardar un evento con id generado', async () => {
      const evento = {
        timestamp: new Date(),
        accion: 'login',
        recurso: 'auth',
        usuarioId: 1,
        email: 'test@test.com',
        ip: '127.0.0.1',
        detalles: null,
        resultado: 'exito' as const,
      };
      mockRepo.create.mockImplementation((data) => data);
      mockRepo.save.mockResolvedValue({});

      await service.registrar(evento);

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accion: 'login',
          recurso: 'auth',
          usuarioId: 1,
        }),
      );
      const createdArg = mockRepo.create.mock.calls[0][0];
      expect(createdArg.id).toMatch(/^audit_\d+_[a-z0-9]+$/);
      expect(mockRepo.save).toHaveBeenCalled();
    });

    it('debe registrar evento con resultado fallo', async () => {
      const evento = {
        timestamp: new Date(),
        accion: 'login',
        recurso: 'auth',
        usuarioId: null,
        email: null,
        ip: '10.0.0.1',
        detalles: { reason: 'bad password' },
        resultado: 'fallo' as const,
      };
      mockRepo.create.mockImplementation((data) => data);
      mockRepo.save.mockResolvedValue({});

      await service.registrar(evento);

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ resultado: 'fallo' }),
      );
    });
  });

  describe('buscar', () => {
    it('debe retornar todos los eventos sin filtros', async () => {
      const eventos = [{ id: 'a1' }, { id: 'a2' }];
      mockQb.getMany.mockResolvedValueOnce(eventos);

      const result = await service.buscar({});

      expect(result).toEqual(eventos);
      expect(mockQb.andWhere).not.toHaveBeenCalled();
    });

    it('debe filtrar por accion', async () => {
      mockQb.getMany.mockResolvedValueOnce([]);

      await service.buscar({ accion: 'login' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('e.accion = :accion', { accion: 'login' });
    });

    it('debe filtrar por usuarioId', async () => {
      mockQb.getMany.mockResolvedValueOnce([]);

      await service.buscar({ usuarioId: 5 });

      expect(mockQb.andWhere).toHaveBeenCalledWith('e.usuario_id = :usuarioId', { usuarioId: 5 });
    });

    it('debe filtrar por resultado', async () => {
      mockQb.getMany.mockResolvedValueOnce([]);

      await service.buscar({ resultado: 'fallo' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('e.resultado = :resultado', { resultado: 'fallo' });
    });

    it('debe filtrar por rango de fechas', async () => {
      mockQb.getMany.mockResolvedValueOnce([]);

      await service.buscar({ desde: '2026-08-01', hasta: '2026-08-08' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('e.timestamp >= :desde', { desde: '2026-08-01' });
      expect(mockQb.andWhere).toHaveBeenCalledWith('e.timestamp <= :hasta', { hasta: '2026-08-08' });
    });

    it('debe combinar multiples filtros', async () => {
      mockQb.getMany.mockResolvedValueOnce([]);

      await service.buscar({ accion: 'login', usuarioId: 1, resultado: 'exito' });

      expect(mockQb.andWhere).toHaveBeenCalledTimes(3);
    });
  });

  describe('obtenerTodos', () => {
    it('debe retornar eventos ordenados por timestamp DESC', async () => {
      const eventos = [{ id: 'x' }];
      mockRepo.find.mockResolvedValueOnce(eventos);

      const result = await service.obtenerTodos();

      expect(result).toEqual(eventos);
      expect(mockRepo.find).toHaveBeenCalledWith({ order: { timestamp: 'DESC' } });
    });
  });
});
