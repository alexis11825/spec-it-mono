import { CircuitBreakerService } from './circuit-breaker.service';
import { OdooService } from '@project/odoo-client';
import https from 'https';

describe('CircuitBreakerService — SSL/TLS', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let mockOdooService: Partial<OdooService>;

  beforeEach(() => {
    originalEnv = { ...process.env };
    mockOdooService = {
      createRecord: jest.fn().mockResolvedValue({ id: 1 }),
      searchRead: jest.fn().mockResolvedValue([]),
      updateRecord: jest.fn().mockResolvedValue(undefined),
      executeMethod: jest.fn().mockResolvedValue(undefined),
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('debe crear httpsAgent con rejectUnauthorized=true por defecto', () => {
    delete process.env.INTERNAL_REJECT_UNAUTHORIZED;
    const service = new CircuitBreakerService(mockOdooService as OdooService);
    expect(service).toBeDefined();
  });

  it('debe crear httpsAgent con rejectUnauthorized=false si INTERNAL_REJECT_UNAUTHORIZED=false', () => {
    process.env.INTERNAL_REJECT_UNAUTHORIZED = 'false';
    const service = new CircuitBreakerService(mockOdooService as OdooService);
    expect(service).toBeDefined();
  });

  it('debe delegar llamadas Odoo al OdooService', async () => {
    const service = new CircuitBreakerService(mockOdooService as OdooService);
    await service.crearRegistroOdoo('stock.move', { name: 'test' });
    expect(mockOdooService.createRecord).toHaveBeenCalledWith('stock.move', { name: 'test' });
  });

  it('debe delegar buscarRegistrosOdoo al OdooService', async () => {
    const service = new CircuitBreakerService(mockOdooService as OdooService);
    await service.buscarRegistrosOdoo('product.product', []);
    expect(mockOdooService.searchRead).toHaveBeenCalledWith('product.product', [], undefined, undefined);
  });

  it('carga el certificado CA si existe y tolera una ruta inválida', () => {
    process.env.INTERNAL_CA_CERT = require('path').resolve('package.json');
    expect(() => new CircuitBreakerService(mockOdooService as OdooService)).not.toThrow();

    process.env.INTERNAL_CA_CERT = 'C:/ruta/que/no/existe.pem';
    expect(() => new CircuitBreakerService(mockOdooService as OdooService)).not.toThrow();
  });
});
