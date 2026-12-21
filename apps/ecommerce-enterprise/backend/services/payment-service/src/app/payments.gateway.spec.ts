import { Test, TestingModule } from '@nestjs/testing';
import { PaymentsGateway } from './payments.gateway';
import { Logger } from '@nestjs/common';

// Mock del servidor Socket.io
const mockEmit = jest.fn();

describe('PaymentsGateway', () => {
  let gateway: PaymentsGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PaymentsGateway],
    }).compile();

    gateway = module.get<PaymentsGateway>(PaymentsGateway);
    
    // Simulamos la inyección del servidor Socket.io
    gateway.server = {
      emit: mockEmit,
    } as any;

    // Espiamos el logger para verificar los mensajes
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('debe estar definido', () => {
    expect(gateway).toBeDefined();
  });

  describe('afterInit', () => {
    it('debe loguear la inicialización del gateway', () => {
      gateway.afterInit();
      expect(Logger.prototype.log).toHaveBeenCalledWith('WebSocket Gateway de pagos inicializado');
    });
  });

  describe('notificarPagoCompletado', () => {
    it('debe emitir un evento de websocket con el orderId, status y la fecha actual', () => {
      const orderId = 12345;
      const status = 'COMPLETED';
      
      // Espiamos Date para evitar inconsistencias en el test
      const mockDate = new Date('2023-10-10T10:00:00.000Z');
      const dateSpy = jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      gateway.notificarPagoCompletado(orderId, status);

      expect(mockEmit).toHaveBeenCalledWith(`payment-status-${orderId}`, {
        orderId: orderId,
        status: status,
        completedAt: mockDate.toISOString(),
      });

      expect(Logger.prototype.log).toHaveBeenCalledWith(
        `WebSocket: emitido payment-status-${orderId} con status=${status}`
      );

      dateSpy.mockRestore(); // Restauramos Date
    });
  });
});