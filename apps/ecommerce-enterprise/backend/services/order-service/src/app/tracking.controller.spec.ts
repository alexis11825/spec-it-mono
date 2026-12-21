import { Test, TestingModule } from '@nestjs/testing';
import { TrackingController } from './tracking.controller';
import { OrderService } from './order.service';

describe('TrackingController', () => {
  let controller: TrackingController;
  let orderService: { obtenerSeguimientoPublico: jest.Mock };

  beforeEach(async () => {
    orderService = {
      obtenerSeguimientoPublico: jest.fn().mockResolvedValue({
        codigo: 'SP-2026-000123',
        estado: 'en_camino',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TrackingController],
      providers: [{ provide: OrderService, useValue: orderService }],
    }).compile();

    controller = module.get(TrackingController);
  });

  it('delega la consulta pública en el servicio', async () => {
    const resultado = await controller.seguimiento('SP-2026-000123');

    expect(orderService.obtenerSeguimientoPublico).toHaveBeenCalledWith('SP-2026-000123');
    expect(resultado).toEqual({ codigo: 'SP-2026-000123', estado: 'en_camino' });
  });
});
