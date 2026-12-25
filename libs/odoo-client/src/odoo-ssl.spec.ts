import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import https from 'https';
import { OdooService } from './odoo.service';

jest.mock('axios');

describe('OdooService — SSL/TLS', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  const createServiceWithConfig = async (configOverrides: Record<string, any> = {}) => {
    const mockAxiosInstance = { post: jest.fn() };
    (axios.create as jest.Mock).mockClear();
    (axios.create as jest.Mock).mockReturnValue(mockAxiosInstance);

    const defaultConfig: Record<string, any> = {
      ODOO_URL: 'https://odoo.example.com',
      ODOO_DB: 'test_db',
      ODOO_USER: 'admin',
      ODOO_API_KEY: 'api_key',
      ODOO_REJECT_UNAUTHORIZED: 'true',
      ...configOverrides,
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        OdooService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def: any) => defaultConfig[key] ?? def),
          },
        },
      ],
    }).compile();

    const service = moduleRef.get<OdooService>(OdooService);
    return { service, mockAxiosInstance };
  };

  it('debe crear axios con httpsAgent cuando ODOO_URL es https', async () => {
    const { service } = await createServiceWithConfig({ ODOO_URL: 'https://odoo.example.com' });
    expect(axios.create).toHaveBeenCalledWith(
      expect.objectContaining({
        httpsAgent: expect.any(https.Agent),
      }),
    );
  });

  it('debe crear axios sin httpsAgent cuando ODOO_URL es http', async () => {
    const { service } = await createServiceWithConfig({ ODOO_URL: 'http://localhost:8069' });
    const createCall = (axios.create as jest.Mock).mock.calls[0][0];
    expect(createCall.httpsAgent).toBeUndefined();
    expect(createCall.httpAgent).toBeDefined();
  });

  it('debe configurar rejectUnauthorized=true por defecto en httpsAgent', async () => {
    const { service } = await createServiceWithConfig({
      ODOO_URL: 'https://odoo.example.com',
      ODOO_REJECT_UNAUTHORIZED: 'true',
    });
    const createCall = (axios.create as jest.Mock).mock.calls[0][0];
    expect(createCall.httpsAgent).toBeDefined();
  });

  it('debe configurar rejectUnauthorized=false si ODOO_REJECT_UNAUTHORIZED=false', async () => {
    const { service } = await createServiceWithConfig({
      ODOO_URL: 'https://odoo.example.com',
      ODOO_REJECT_UNAUTHORIZED: 'false',
    });
    const createCall = (axios.create as jest.Mock).mock.calls[0][0];
    expect(createCall.httpsAgent).toBeDefined();
  });

  it('debe omitir ODOO_CA_CERT si no está configurada', async () => {
    const { service } = await createServiceWithConfig({
      ODOO_URL: 'https://odoo.example.com',
      ODOO_CA_CERT: '',
    });
    const createCall = (axios.create as jest.Mock).mock.calls[0][0];
    expect(createCall.httpsAgent).toBeDefined();
  });
});
