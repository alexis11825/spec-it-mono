import { Test, TestingModule } from '@nestjs/testing';
import { HttpProxyService } from './http-proxy.service';
import { HttpClient } from '../common/http-client';
import { AppConfigService } from '../common/app-config.service';

describe('HttpProxyService', () => {
  let service: HttpProxyService;
  let httpClient: jest.Mocked<HttpClient>;
  let config: AppConfigService;

  beforeEach(async () => {
    const mockConfig = {
      productServiceUrl: 'http://localhost:3001',
      orderServiceUrl: 'http://localhost:3002',
      paymentServiceUrl: 'http://localhost:3003',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HttpProxyService,
        {
          provide: HttpClient,
          useValue: { request: jest.fn() },
        },
        {
          provide: AppConfigService,
          useValue: mockConfig,
        },
      ],
    }).compile();

    service = module.get<HttpProxyService>(HttpProxyService);
    httpClient = module.get(HttpClient);
    config = module.get(AppConfigService);
  });

  describe('forward', () => {
    it('debe construir la URL correcta para products', async () => {
      httpClient.request.mockResolvedValue({ data: [{ id: 1 }] });
      await service.forward('products', 'products', 'GET');
      expect(httpClient.request).toHaveBeenCalledWith('GET', 'http://localhost:3001/api/v1/products', expect.any(Object));
    });

    it('debe construir la URL correcta para orders', async () => {
      httpClient.request.mockResolvedValue({ data: { id: 1 } });
      await service.forward('orders', 'orders/1', 'GET');
      expect(httpClient.request).toHaveBeenCalledWith('GET', 'http://localhost:3002/api/v1/orders/1', expect.any(Object));
    });

    it('debe construir la URL correcta para payments', async () => {
      httpClient.request.mockResolvedValue({ data: { id: 1 } });
      await service.forward('payments', 'payments/create', 'POST', { amount: 100 });
      expect(httpClient.request).toHaveBeenCalledWith('POST', 'http://localhost:3003/api/v1/payments/create', expect.any(Object));
    });

    it('debe lanzar error si el servicio no está registrado', async () => {
      await expect(service.forward('unknown', 'test', 'GET')).rejects.toThrow('Servicio "unknown" no registrado');
    });

    it('debe propagar errores del servicio destino', async () => {
      httpClient.request.mockRejectedValue(new Error('Service unavailable'));
      await expect(service.forward('products', 'products', 'GET')).rejects.toThrow('Service unavailable');
    });

    it('debe incluir headers personalizados', async () => {
      httpClient.request.mockResolvedValue({ data: {} });
      await service.forward('products', 'products', 'GET', undefined, { Authorization: 'Bearer token123' });
      const callArgs = httpClient.request.mock.calls[0];
      expect(callArgs[2].headers).toHaveProperty('Authorization', 'Bearer token123');
      expect(callArgs[2].headers).toHaveProperty('Content-Type', 'application/json');
    });

    it('debe reenviar el body en POST', async () => {
      httpClient.request.mockResolvedValue({ data: { id: 1 } });
      const body = { name: 'Product', price: 100 };
      await service.forward('products', 'products', 'POST', body);
      const callArgs = httpClient.request.mock.calls[0];
      expect(callArgs[2].body).toEqual(body);
    });
  });
});
