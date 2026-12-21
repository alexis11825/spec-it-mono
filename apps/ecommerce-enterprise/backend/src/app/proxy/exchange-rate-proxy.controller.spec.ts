import { Test, TestingModule } from '@nestjs/testing';
import { ExchangeRateProxyController } from './exchange-rate-proxy.controller';
import { HttpProxyService } from './http-proxy.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

describe('ExchangeRateProxyController', () => {
  let controller: ExchangeRateProxyController;
  let proxyService: HttpProxyService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExchangeRateProxyController],
      providers: [
        {
          provide: HttpProxyService,
          useValue: {
            forward: jest.fn(),
          },
        },
      ],
    })
      // Los guards se sobrescriben para evitar errores de dependencias en el contexto de prueba
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ExchangeRateProxyController>(ExchangeRateProxyController);
    proxyService = module.get<HttpProxyService>(HttpProxyService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('obtenerTodas', () => {
    it('debe llamar a forward con los parámetros correctos', async () => {
      await controller.obtenerTodas();
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'exchange-rates', 'GET');
    });
  });

  describe('convertir', () => {
    it('debe llamar a forward con la ruta de conversión y los query params', async () => {
      const amount = '100';
      const from = 'USD';
      const to = 'EUR';
      const expectedPath = `exchange-rates/convert?amount=${amount}&from=${from}&to=${to}`;

      await controller.convertir(amount, from, to);

      expect(proxyService.forward).toHaveBeenCalledWith('products', expectedPath, 'GET');
    });
  });

  describe('actualizarTasa', () => {
    it('debe llamar a forward con el método POST y el body', async () => {
      const body = { from: 'USD', to: 'EUR', rate: 0.85 };
      await controller.actualizarTasa(body);
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'exchange-rates', 'POST', body);
    });
  });

  describe('eliminarTasa', () => {
    it('debe llamar a forward con DELETE y el id en la ruta', async () => {
      await controller.eliminarTasa('7');
      expect(proxyService.forward).toHaveBeenCalledWith('products', 'exchange-rates/7', 'DELETE');
    });
  });
});