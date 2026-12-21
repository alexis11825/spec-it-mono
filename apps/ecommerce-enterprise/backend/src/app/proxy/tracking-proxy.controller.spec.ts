import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { TrackingProxyController } from './tracking-proxy.controller';
import { HttpProxyService } from './http-proxy.service';

describe('TrackingProxyController', () => {
  let controller: TrackingProxyController;
  let proxy: { forward: jest.Mock };

  beforeEach(async () => {
    proxy = { forward: jest.fn().mockResolvedValue({ codigo: 'SP-2026-000123' }) };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TrackingProxyController],
      providers: [{ provide: HttpProxyService, useValue: proxy }],
    }).compile();

    controller = module.get(TrackingProxyController);
  });

  it('reenvía la guía al order-service', async () => {
    const resultado = await controller.seguimiento('SP-2026-000123');

    expect(proxy.forward).toHaveBeenCalledWith(
      'orders',
      'orders/tracking/SP-2026-000123',
      'GET',
    );
    expect(resultado).toEqual({ codigo: 'SP-2026-000123' });
  });

  it('escapa la guía antes de reenviarla', async () => {
    await controller.seguimiento('CUP-77A');

    expect(proxy.forward).toHaveBeenCalledWith('orders', 'orders/tracking/CUP-77A', 'GET');
  });

  it('rechaza guías con formato inválido sin reenviar', () => {
    expect(() => controller.seguimiento('../orders')).toThrow(NotFoundException);
    expect(proxy.forward).not.toHaveBeenCalled();
  });
});
