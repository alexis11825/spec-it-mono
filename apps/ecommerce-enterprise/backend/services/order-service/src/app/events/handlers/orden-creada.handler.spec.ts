import { Test, TestingModule } from '@nestjs/testing';
import { OrdenCreadaHandler } from './orden-creada.handler';
import { OrdenCreadaEvent } from '../orden-creada.event';
import { Logger } from '@nestjs/common';

describe('OrdenCreadaHandler', () => {
  let handler: OrdenCreadaHandler;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OrdenCreadaHandler],
    }).compile();

    handler = module.get<OrdenCreadaHandler>(OrdenCreadaHandler);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  it('should be defined', () => {
    expect(handler).toBeDefined();
  });

  describe('handle', () => {
    it('debe manejar el evento sin llamar outbox.guardar (ya se publicó transaccionalmente)', async () => {
      const event = new OrdenCreadaEvent(
        456,
        [{ productId: 2, quantity: 1, price: 50 }],
        50.00,
      );

      // El handler solo loguea; el outbox ya se guardó en OrderService.crear()
      await expect(handler.handle(event)).resolves.toBeUndefined();
    });
  });
});
