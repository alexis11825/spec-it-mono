import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { OdooService } from './odoo.service';

jest.mock('axios');

describe('OdooService', () => {
  let service: OdooService;
  let configService: ConfigService;
  let mockAxiosInstance: { post: jest.Mock };

  beforeEach(async () => {
    mockAxiosInstance = {
      post: jest.fn(),
    };

    (axios.create as jest.Mock).mockReturnValue(mockAxiosInstance);

    const moduleRef = await Test.createTestingModule({
      providers: [
        OdooService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def: any) => {
              const config = {
                ODOO_URL: 'http://localhost:8069',
                ODOO_DB: 'test_db',
                ODOO_USER: 'admin',
                ODOO_API_KEY: 'api_key_123',
              };
              return config[key] || def;
            }),
          },
        },
      ],
    }).compile();

    service = moduleRef.get<OdooService>(OdooService);
    configService = moduleRef.get<ConfigService>(ConfigService);

    // Mock de autenticación interna
    mockAxiosInstance.post.mockResolvedValue({
      data: { result: 99, error: null },
    });
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debería autenticar en onModuleInit y guardar el uid', async () => {
    await service.onModuleInit();
    expect(mockAxiosInstance.post).toHaveBeenCalledWith('/jsonrpc', expect.objectContaining({
      params: expect.objectContaining({
        args: ['test_db', 'admin', 'api_key_123', {}],
      }),
    }));
  });

  it('createRecord debería llamar a jsonRpc con los parámetros correctos', async () => {
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 99, error: null } }); // Auth
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 123, error: null } }); // Create

    await service.onModuleInit();
    const result = await service.createRecord('sale.order', { name: 'Test' });

    expect(result).toEqual({ id: 123 });
    expect(mockAxiosInstance.post).toHaveBeenLastCalledWith('/jsonrpc', expect.objectContaining({
      params: expect.objectContaining({
        method: 'execute_kw',
        args: ['test_db', 99, 'api_key_123', 'sale.order', 'create', [{ name: 'Test' }]],
      }),
    }));
  });

  it('createRecord con contexto envía kwargs.context en execute_kw', async () => {
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 99, error: null } }); // Auth
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 456, error: null } }); // Create

    await service.onModuleInit();
    const context = { active_model: 'account.move', active_ids: [10] };
    const result = await service.createRecord('account.payment.register', { amount: 100 }, context);

    expect(result).toEqual({ id: 456 });
    expect(mockAxiosInstance.post).toHaveBeenLastCalledWith('/jsonrpc', expect.objectContaining({
      params: expect.objectContaining({
        method: 'execute_kw',
        args: ['test_db', 99, 'api_key_123', 'account.payment.register', 'create', [{ amount: 100 }], { context }],
      }),
    }));
  });

  it('executeMethod fusiona el contexto en kwargs', async () => {
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 99, error: null } }); // Auth
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: true, error: null } });

    await service.onModuleInit();
    const context = { active_model: 'account.move', active_ids: [10] };
    const result = await service.executeMethod('account.move.reversal', 'refund_moves', [5], { foo: 1 }, context);

    expect(result).toBe(true);
    expect(mockAxiosInstance.post).toHaveBeenLastCalledWith('/jsonrpc', expect.objectContaining({
      params: expect.objectContaining({
        method: 'execute_kw',
        args: ['test_db', 99, 'api_key_123', 'account.move.reversal', 'refund_moves', [5], { foo: 1, context }],
      }),
    }));
  });

  it('searchRead debería retornar un array de resultados', async () => {
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 99, error: null } }); // Auth
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: [{ id: 1, name: 'Product 1' }], error: null } });

    await service.onModuleInit();
    const result = await service.searchRead('product.product', [['active', '=', true]], ['id', 'name'], 10);

    expect(result).toEqual([{ id: 1, name: 'Product 1' }]);
  });

  it('debería lanzar error si Odoo responde con data.error', async () => {
    mockAxiosInstance.post.mockResolvedValueOnce({ data: { result: 99, error: null } }); // Auth
    mockAxiosInstance.post.mockResolvedValueOnce({
      data: { error: { data: { message: 'Odoo Server Error' } } },
    });

    await service.onModuleInit();
    await expect(service.searchRead('product.product')).rejects.toThrow('Odoo error: Odoo Server Error');
  });
});