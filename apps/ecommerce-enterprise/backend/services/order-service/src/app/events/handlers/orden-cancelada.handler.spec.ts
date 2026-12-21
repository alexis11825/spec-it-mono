import { Test, TestingModule } from '@nestjs/testing';
import { OrdenCanceladaHandler } from './orden-cancelada.handler';
import { OrdenCanceladaEvent } from '../orden-cancelada.event';
import { Logger } from '@nestjs/common';

describe('OrdenCanceladaHandler', () => {
  let handler: OrdenCanceladaHandler;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OrdenCanceladaHandler],
    }).compile();

    handler = module.get<OrdenCanceladaHandler>(OrdenCanceladaHandler);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('should be defined', () => {
    expect(handler).toBeDefined();
  });

  describe('handle', () => {
    it('debe manejar el evento sin llamar outbox.guardar (ya se publicó transaccionalmente)', async () => {
      const event = new OrdenCanceladaEvent(123, 'User cancelled');

      // El handler solo loguea; el outbox ya se guardó en OrderService.actualizarEstado()
      await expect(handler.handle(event)).resolves.toBeUndefined();
    });
  });
});
