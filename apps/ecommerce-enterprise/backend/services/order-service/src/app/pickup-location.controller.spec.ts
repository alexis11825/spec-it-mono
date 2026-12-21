import { Test, TestingModule } from '@nestjs/testing';
import { PickupLocationController } from './pickup-location.controller';
import { PickupLocationService } from './pickup-location.service';
import { PickupLocation } from './pickup-location.entity';

describe('PickupLocationController', () => {
  let controller: PickupLocationController;
  let service: PickupLocationService;

  const mockService = {
    obtenerActivos: jest.fn(),
    obtenerTodos: jest.fn(),
    obtenerPorId: jest.fn(),
    crear: jest.fn(),
    actualizar: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PickupLocationController],
      providers: [
        { provide: PickupLocationService, useValue: mockService },
      ],
    }).compile();

    controller = module.get<PickupLocationController>(PickupLocationController);
    service = module.get<PickupLocationService>(PickupLocationService);
  });

  afterEach(() => jest.clearAllMocks());

  it('debería estar definido', () => {
    expect(controller).toBeDefined();
  });

  it('obtenerActivos debería llamar al servicio', async () => {
    const mockResult = [{ id: 1 } as PickupLocation];
    jest.spyOn(service, 'obtenerActivos').mockResolvedValue(mockResult);
    expect(await controller.obtenerActivos()).toEqual(mockResult);
  });

  it('obtenerTodos debería llamar al servicio', async () => {
    const mockResult = [{ id: 1 } as PickupLocation];
    jest.spyOn(service, 'obtenerTodos').mockResolvedValue(mockResult);
    expect(await controller.obtenerTodos()).toEqual(mockResult);
  });

  it('obtenerPorId debería llamar al servicio con el ID transformado a número', async () => {
    const mockResult = { id: 1 } as PickupLocation;
    jest.spyOn(service, 'obtenerPorId').mockResolvedValue(mockResult);
    expect(await controller.obtenerPorId('1')).toEqual(mockResult);
    expect(service.obtenerPorId).toHaveBeenCalledWith(1);
  });

  it('crear debería llamar al servicio con el DTO', async () => {
    const dto = { nombre: 'Test' } as Partial<PickupLocation>;
    const mockResult = { id: 1, ...dto } as PickupLocation;
    jest.spyOn(service, 'crear').mockResolvedValue(mockResult);
    expect(await controller.crear(dto)).toEqual(mockResult);
    expect(service.crear).toHaveBeenCalledWith(dto);
  });

  it('actualizar debería llamar al servicio con el ID y el DTO', async () => {
    const dto = { nombre: 'Updated' } as Partial<PickupLocation>;
    const mockResult = { id: 1, ...dto } as PickupLocation;
    jest.spyOn(service, 'actualizar').mockResolvedValue(mockResult);
    expect(await controller.actualizar('1', dto)).toEqual(mockResult);
    expect(service.actualizar).toHaveBeenCalledWith(1, dto);
  });
});