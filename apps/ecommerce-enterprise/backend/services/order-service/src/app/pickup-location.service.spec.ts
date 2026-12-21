import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PickupLocationService } from './pickup-location.service';
import { PickupLocation } from './pickup-location.entity';

const mockLocation: PickupLocation = {
  id: 1,
  nombre: 'Tienda Central',
  provincia: 'La Habana',
  municipio: 'Plaza',
  direccion: 'Calle 23 #456',
  activo: true,
  createdAt: new Date(),
  updatedAt: new Date(),
} as PickupLocation;

const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
};

describe('PickupLocationService', () => {
  let service: PickupLocationService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PickupLocationService,
        { provide: getRepositoryToken(PickupLocation), useValue: mockRepo },
      ],
    }).compile();
    service = module.get<PickupLocationService>(PickupLocationService);
  });

  it('debe estar definido', () => expect(service).toBeDefined());

  describe('obtenerActivos', () => {
    it('debe retornar solo ubicaciones activas', async () => {
      mockRepo.find.mockResolvedValueOnce([mockLocation]);
      const result = await service.obtenerActivos();
      expect(result).toHaveLength(1);
      expect(mockRepo.find).toHaveBeenCalledWith({
        where: { activo: true },
        order: { provincia: 'ASC', municipio: 'ASC', nombre: 'ASC' },
      });
    });
  });

  describe('obtenerTodos', () => {
    it('debe retornar todas las ubicaciones', async () => {
      mockRepo.find.mockResolvedValueOnce([mockLocation]);
      const result = await service.obtenerTodos();
      expect(result).toHaveLength(1);
    });
  });

  describe('obtenerPorId', () => {
    it('debe retornar la ubicación por id', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockLocation);
      const result = await service.obtenerPorId(1);
      expect(result).toEqual(mockLocation);
    });

    it('debe retornar null si no existe', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      expect(await service.obtenerPorId(999)).toBeNull();
    });
  });

  describe('crear', () => {
    it('debe crear una ubicación', async () => {
      mockRepo.create.mockReturnValue(mockLocation);
      mockRepo.save.mockResolvedValueOnce(mockLocation);
      const result = await service.crear({ nombre: 'Nueva' });
      expect(result).toEqual(mockLocation);
    });
  });

  describe('actualizar', () => {
    it('debe actualizar la ubicación', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockRepo.findOne.mockResolvedValueOnce({ ...mockLocation, nombre: 'Actualizada' });
      const result = await service.actualizar(1, { nombre: 'Actualizada' });
      expect(mockRepo.update).toHaveBeenCalledWith(1, { nombre: 'Actualizada' });
    });
  });

  describe('desactivar', () => {
    it('debe desactivar la ubicación', async () => {
      mockRepo.update.mockResolvedValueOnce({ affected: 1 });
      await service.desactivar(1);
      expect(mockRepo.update).toHaveBeenCalledWith(1, { activo: false });
    });
  });
});
