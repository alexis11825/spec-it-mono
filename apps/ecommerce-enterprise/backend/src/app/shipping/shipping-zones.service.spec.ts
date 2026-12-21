import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ShippingZonesService } from './shipping-zones.service';
import { ShippingZone } from './shipping-zone.entity';
import { ShippingLocalidad } from './shipping-localidad.entity';

describe('ShippingZonesService', () => {
  let service: ShippingZonesService;

  const mockRepo = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  const mockLocalidadesRepo = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockLocalidadesRepo.find.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShippingZonesService,
        { provide: getRepositoryToken(ShippingZone), useValue: mockRepo },
        { provide: getRepositoryToken(ShippingLocalidad), useValue: mockLocalidadesRepo },
      ],
    }).compile();

    service = module.get<ShippingZonesService>(ShippingZonesService);
  });

  const zonaNacional = (): ShippingZone => ({
    id: 1,
    nombre: 'Cuba (tarifa nacional)',
    provincias: ['La Habana', 'Artemisa', 'Pinar del Río', 'Isla de la Juventud'],
    tarifaFija: 350,
    envioGratisDesde: 5000,
    tarifaPorKg: null,
    metodosEnvio: ['Domicilio', 'Mensajería'],
    activo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as ShippingZone);

  const localidadIsla = (nombre: string, tarifaFija: number): ShippingLocalidad => ({
    id: 1,
    provincia: 'Isla de la Juventud',
    municipio: 'Isla de la Juventud',
    nombre,
    tarifaFija,
    activo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as ShippingLocalidad);

  describe('cotizar', () => {
    it('debe devolver la tarifa fija si la zona cubre la provincia', async () => {
      mockRepo.find.mockResolvedValue([zonaNacional()]);

      const result = await service.cotizar('La Habana', 1000);

      expect(result).toEqual({
        zona: 'Cuba (tarifa nacional)',
        localidad: null,
        costo: 350,
        envioGratis: false,
        metodosEnvio: ['Domicilio', 'Mensajería'],
      });
    });

    it('debe normalizar provincia en minúsculas y espacios al comparar', async () => {
      mockRepo.find.mockResolvedValue([zonaNacional()]);

      const result = await service.cotizar('  la habana  ', 1000);

      expect(result.zona).toBe('Cuba (tarifa nacional)');
      expect(result.costo).toBe(350);
    });

    it('debe aplicar envío gratis si el subtotal supera el umbral de la zona', async () => {
      mockRepo.find.mockResolvedValue([zonaNacional()]);

      const result = await service.cotizar('La Habana', 5000);

      expect(result).toEqual({
        zona: 'Cuba (tarifa nacional)',
        localidad: null,
        costo: 0,
        envioGratis: true,
        metodosEnvio: ['Domicilio', 'Mensajería'],
      });
    });

    it('debe sumar el recargo por kilogramo si la zona lo define', async () => {
      mockRepo.find.mockResolvedValue([{ ...zonaNacional(), tarifaPorKg: 20 } as ShippingZone]);

      const result = await service.cotizar('La Habana', 1000, 2.5);

      expect(result.costo).toBe(350 + 20 * 2.5);
    });

    it('debe responder zona null y costo 0 si ninguna zona cubre la provincia', async () => {
      mockRepo.find.mockResolvedValue([zonaNacional()]);

      const result = await service.cotizar('Santiago de Cuba', 1000);

      expect(result).toEqual({ zona: null, localidad: null, costo: 0, envioGratis: false, metodosEnvio: [] });
    });

    it('debe responder zona null y costo 0 si no hay zonas activas', async () => {
      mockRepo.find.mockResolvedValue([]);

      const result = await service.cotizar('La Habana', 1000);

      expect(result).toEqual({ zona: null, localidad: null, costo: 0, envioGratis: false, metodosEnvio: [] });
    });

    describe('con localidades (pueblos)', () => {
      it('debe aplicar la tarifa del pueblo cuando provincia + municipio coinciden', async () => {
        mockRepo.find.mockResolvedValue([zonaNacional()]);
        mockLocalidadesRepo.find.mockResolvedValue([localidadIsla('Nueva Gerona', 100)]);

        const result = await service.cotizar('Isla de la Juventud', 1000, 0, 'Nueva Gerona');

        expect(result).toEqual({
          zona: 'Nueva Gerona',
          localidad: 'Nueva Gerona',
          costo: 100,
          envioGratis: false,
          metodosEnvio: ['Domicilio', 'Mensajería'],
        });
      });

      it('debe normalizar municipio y provincia al comparar la localidad', async () => {
        mockRepo.find.mockResolvedValue([zonaNacional()]);
        mockLocalidadesRepo.find.mockResolvedValue([localidadIsla('La Fe', 150)]);

        const result = await service.cotizar('  isla de la juventud ', 1000, 0, '  la fe ');

        expect(result.localidad).toBe('La Fe');
        expect(result.costo).toBe(150);
      });

      it('debe heredar el umbral de envío gratis de la zona de la provincia', async () => {
        mockRepo.find.mockResolvedValue([zonaNacional()]);
        mockLocalidadesRepo.find.mockResolvedValue([localidadIsla('La Fe', 150)]);

        const result = await service.cotizar('Isla de la Juventud', 5000, 0, 'La Fe');

        expect(result.costo).toBe(0);
        expect(result.envioGratis).toBe(true);
        expect(result.localidad).toBe('La Fe');
      });

      it('debe caer a la zona si el municipio no coincide con ninguna localidad', async () => {
        mockRepo.find.mockResolvedValue([zonaNacional()]);
        mockLocalidadesRepo.find.mockResolvedValue([localidadIsla('Nueva Gerona', 100)]);

        const result = await service.cotizar('Isla de la Juventud', 1000, 0, 'Otro Pueblo');

        expect(result.zona).toBe('Cuba (tarifa nacional)');
        expect(result.localidad).toBeNull();
        expect(result.costo).toBe(350);
      });

      it('debe aplicar la tarifa del pueblo aunque ninguna zona cubra la provincia', async () => {
        mockRepo.find.mockResolvedValue([]);
        mockLocalidadesRepo.find.mockResolvedValue([localidadIsla('Nueva Gerona', 100)]);

        const result = await service.cotizar('Isla de la Juventud', 1000, 0, 'Nueva Gerona');

        expect(result.localidad).toBe('Nueva Gerona');
        expect(result.costo).toBe(100);
        expect(result.metodosEnvio).toEqual([]);
      });

      it('no debe consultar localidades si no se envía municipio', async () => {
        mockRepo.find.mockResolvedValue([zonaNacional()]);

        const result = await service.cotizar('Isla de la Juventud', 1000);

        expect(mockLocalidadesRepo.find).not.toHaveBeenCalled();
        expect(result.localidad).toBeNull();
        expect(result.costo).toBe(350);
      });
    });
  });

  describe('obtener', () => {
    it('debe lanzar NotFoundException si no existe', async () => {
      mockRepo.findOneBy.mockResolvedValue(null);
      await expect(service.obtener(99)).rejects.toThrow(NotFoundException);
    });
  });

  describe('crear', () => {
    it('debe rechazar una zona sin nombre', async () => {
      await expect(service.crear({ nombre: '' })).rejects.toThrow(BadRequestException);
    });

    it('debe rechazar una tarifa fija negativa', async () => {
      await expect(service.crear({ nombre: 'Z', tarifaFija: -1 })).rejects.toThrow(BadRequestException);
    });
  });

  describe('crearLocalidad', () => {
    it('debe rechazar una localidad sin provincia, municipio, pueblo o tarifa', async () => {
      await expect(service.crearLocalidad({ municipio: 'X', nombre: 'Y', tarifaFija: 10 }))
        .rejects.toThrow(BadRequestException);
      await expect(service.crearLocalidad({ provincia: 'X', nombre: 'Y', tarifaFija: 10 }))
        .rejects.toThrow(BadRequestException);
      await expect(service.crearLocalidad({ provincia: 'X', municipio: 'Y', tarifaFija: 10 }))
        .rejects.toThrow(BadRequestException);
      await expect(service.crearLocalidad({ provincia: 'X', municipio: 'Y', nombre: 'Z' }))
        .rejects.toThrow(BadRequestException);
    });

    it('debe crear la localidad activa por defecto', async () => {
      mockLocalidadesRepo.create.mockImplementation((d: unknown) => d);
      mockLocalidadesRepo.save.mockImplementation((d: unknown) => Promise.resolve(d));

      const result = await service.crearLocalidad({
        provincia: 'Isla de la Juventud',
        municipio: 'Isla de la Juventud',
        nombre: 'Cocodrilo',
        tarifaFija: 200,
      });

      expect(result.activo).toBe(true);
      expect(result.nombre).toBe('Cocodrilo');
    });
  });
});
