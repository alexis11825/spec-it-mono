import { Test, TestingModule } from '@nestjs/testing';
import { NotificationController } from './notification.controller';
import { NotificationQueueService } from './notification-queue.service';
import { CrearNotificacionDto } from './dto/crear-notificacion.dto';

const mockNotificationService = {
  findAll: jest.fn(),
  obtenerDeadLettered: jest.fn(),
  findById: jest.fn(),
  encolarNotificacion: jest.fn(),
  procesarPendientes: jest.fn(),
  reintentarDeadLettered: jest.fn(),
};

describe('NotificationController', () => {
  let controller: NotificationController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationController],
      providers: [
        { provide: NotificationQueueService, useValue: mockNotificationService },
      ],
    }).compile();
    controller = module.get<NotificationController>(NotificationController);
  });

  it('debe estar definido', () => expect(controller).toBeDefined());

  describe('findAll', () => {
    it('debe retornar notificaciones filtradas por status', async () => {
      mockNotificationService.findAll.mockResolvedValueOnce([]);
      const result = await controller.findAll('pending');
      expect(result).toEqual([]);
      expect(mockNotificationService.findAll).toHaveBeenCalledWith('pending');
    });

    it('debe retornar todas si no se pasa status', async () => {
      mockNotificationService.findAll.mockResolvedValueOnce([]);
      const result = await controller.findAll(undefined);
      expect(mockNotificationService.findAll).toHaveBeenCalledWith(undefined);
    });
  });

  describe('findDeadLettered', () => {
    it('debe retornar notificaciones en DLQ', async () => {
      mockNotificationService.obtenerDeadLettered.mockResolvedValueOnce([]);
      const result = await controller.findDeadLettered();
      expect(result).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('debe retornar notificación por id', async () => {
      mockNotificationService.findById.mockResolvedValueOnce({ id: '1' });
      const result = await controller.findOne('1');
      expect(result).toEqual({ id: '1' });
    });
  });

  describe('crear', () => {
    it('debe encolar una notificación', async () => {
      const dto: CrearNotificacionDto = {
        tipo: 'email',
        destinatario: 'test@test.com',
        asunto: 'Test',
        cuerpo: 'Body',
      };
      mockNotificationService.encolarNotificacion.mockResolvedValueOnce({ id: '1', status: 'pending' });
      const result = await controller.crear(dto);
      expect(mockNotificationService.encolarNotificacion).toHaveBeenCalledWith(dto);
    });
  });

  describe('procesar', () => {
    it('debe procesar pendientes y retornar conteo', async () => {
      mockNotificationService.procesarPendientes.mockResolvedValueOnce(3);
      const result = await controller.procesar();
      expect(result).toEqual({ procesadas: 3 });
    });
  });

  describe('retryDeadLettered', () => {
    it('debe reintentar y retornar success true', async () => {
      mockNotificationService.reintentarDeadLettered.mockResolvedValueOnce(true);
      const result = await controller.retryDeadLettered('1');
      expect(result).toEqual({ success: true });
    });

    it('debe retornar success false si no se puede reintentar', async () => {
      mockNotificationService.reintentarDeadLettered.mockResolvedValueOnce(false);
      const result = await controller.retryDeadLettered('nonexistent');
      expect(result).toEqual({ success: false });
    });
  });
});
