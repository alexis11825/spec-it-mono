// circuit-breaker.service.spec.ts
import { Test } from '@nestjs/testing';
import axios from 'axios';
import { CircuitBreakerService } from './circuit-breaker.service';
import { OdooService } from '@project/odoo-client';

// Mockeamos axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('CircuitBreakerService', () => {
  let service: CircuitBreakerService;
  let odooService: jest.Mocked<OdooService>;

  beforeEach(async () => {
    // Mock del OdooService
    const odooMock = {
      createRecord: jest.fn(),
      searchRead: jest.fn(),
      updateRecord: jest.fn(),
      executeMethod: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CircuitBreakerService,
        { provide: OdooService, useValue: odooMock },
      ],
    }).compile();

    service = moduleRef.get<CircuitBreakerService>(CircuitBreakerService);
    odooService = moduleRef.get(OdooService);

    // Reseteamos los mocks de axios antes de cada prueba
    mockedAxios.get.mockReset();
    mockedAxios.post.mockReset();
    mockedAxios.patch.mockReset();
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('Métodos HTTP', () => {
    it('httpGet debería llamar a axios.get con la url y config', async () => {
      const url = 'https://api.example.com/data';
      const config = { headers: { Auth: 'Bearer token' } };
      
      // Simulamos que axios responde correctamente
      mockedAxios.get.mockResolvedValue({ data: 'ok' });
      
      // Espiamos el método fire del circuit breaker interno
      const fireSpy = jest.spyOn(service['cbHttpGet'], 'fire');

      await service.httpGet(url, config);

      expect(fireSpy).toHaveBeenCalledWith(url, config);
    });

    it('httpPost debería llamar a axios.post con la url, data y config', async () => {
      const url = 'https://api.example.com/data';
      const data = { name: 'test' };
      const config = { headers: { Auth: 'Bearer token' } };
      
      mockedAxios.post.mockResolvedValue({ data: 'ok' });
      const fireSpy = jest.spyOn(service['cbHttpPost'], 'fire');

      await service.httpPost(url, data, config);

      expect(fireSpy).toHaveBeenCalledWith(url, data, config);
    });

    it('httpPatch debería llamar a axios.patch con la url, data y config', async () => {
      const url = 'https://api.example.com/data';
      const data = { name: 'updated' };
      
      mockedAxios.patch.mockResolvedValue({ data: 'ok' });
      const fireSpy = jest.spyOn(service['cbHttpPatch'], 'fire');

      await service.httpPatch(url, data);

      expect(fireSpy).toHaveBeenCalledWith(url, data, undefined);
    });
  });

  describe('Métodos de Odoo', () => {
    it('crearRegistroOdoo debería disparar createRecord en OdooService', async () => {
      const model = 'product.template';
      const data = { name: 'Product 1' };
      
      odooService.createRecord.mockResolvedValue({ id: 1 });
      const fireSpy = jest.spyOn(service['cbOdooCreateRecord'], 'fire');

      await service.crearRegistroOdoo(model, data);

      expect(fireSpy).toHaveBeenCalledWith(model, data);
      expect(odooService.createRecord).toHaveBeenCalledWith(model, data);
    });

    it('buscarRegistrosOdoo debería disparar searchRead en OdooService', async () => {
      const model = 'product.template';
      const domain = [['id', '=', 1]];
      const fields = ['id', 'name'];
      const limit = 10;
      
      odooService.searchRead.mockResolvedValue([{ id: 1 }]);
      const fireSpy = jest.spyOn(service['cbOdooSearchRead'], 'fire');

      await service.buscarRegistrosOdoo(model, domain, fields, limit);

      expect(fireSpy).toHaveBeenCalledWith(model, domain, fields, limit);
      expect(odooService.searchRead).toHaveBeenCalledWith(model, domain, fields, limit);
    });

    it('actualizarRegistroOdoo debería disparar updateRecord en OdooService', async () => {
      const model = 'product.template';
      const id = 1;
      const data = { name: 'Updated' };
      
      odooService.updateRecord.mockResolvedValue(undefined);
      const fireSpy = jest.spyOn(service['cbOdooUpdateRecord'], 'fire');

      await service.actualizarRegistroOdoo(model, id, data);

      expect(fireSpy).toHaveBeenCalledWith(model, id, data);
      expect(odooService.updateRecord).toHaveBeenCalledWith(model, id, data);
    });

    it('ejecutarMetodoOdoo debería disparar executeMethod en OdooService', async () => {
      const model = 'sale.order';
      const method = 'action_confirm';
      const args = [1];
      
      odooService.executeMethod.mockResolvedValue(true);
      const fireSpy = jest.spyOn(service['cbOdooExecuteMethod'], 'fire');

      await service.ejecutarMetodoOdoo(model, method, args);

      expect(fireSpy).toHaveBeenCalledWith(model, method, args);
      expect(odooService.executeMethod).toHaveBeenCalledWith(model, method, args);
    });
  });

  describe('Fallbacks', () => {
    // Nota: Para probar los fallbacks reales sin esperar timeouts de opossum,
    // forzamos un error en el mock para que el CB ejecute su fallback inmediatamente.
    it('buscarRegistrosOdoo debería retornar [] si el circuito falla (fallback)', async () => {
      const model = 'product.template';
      const domain = [];

      // Hacemos que odoo lance un error para activar el fallback de opossum
      odooService.searchRead.mockRejectedValue(new Error('Odoo down'));

      // Forzamos el rechazo para que ejecute el fallback configurado en el constructor
      const result = await service['cbOdooSearchRead'].fire(model, domain);

      expect(result).toEqual([]);
    });

    it('los fallbacks HTTP devuelven null y aceptan URLs http y https', async () => {
      mockedAxios.get.mockRejectedValueOnce(new Error('down'));
      await expect(service.httpGet('http://localhost/x')).resolves.toBeNull();
      mockedAxios.post.mockRejectedValueOnce(new Error('down'));
      await expect(service.httpPost('https://localhost/x', { a: 1 })).resolves.toBeNull();
      mockedAxios.patch.mockRejectedValueOnce(new Error('down'));
      await expect(service.httpPatch('http://localhost/x', { a: 1 })).resolves.toBeNull();

      mockedAxios.get.mockResolvedValueOnce({ data: 'ok' });
      await expect(service.httpGet('http://localhost/x')).resolves.toEqual({ data: 'ok' });
      mockedAxios.post.mockResolvedValueOnce({ data: 'ok' });
      await expect(service.httpPost('http://localhost/x', { a: 1 })).resolves.toEqual({ data: 'ok' });
    });

    it('los fallbacks Odoo devuelven null, {} o undefined según el método', async () => {
      odooService.createRecord.mockRejectedValueOnce(new Error('down'));
      await expect(service.crearRegistroOdoo('res.partner', { name: 'x' })).resolves.toBeNull();

      odooService.updateRecord.mockRejectedValueOnce(new Error('down'));
      await expect(service.actualizarRegistroOdoo('res.partner', 1, {})).resolves.toBeUndefined();

      odooService.executeMethod.mockRejectedValueOnce(new Error('down'));
      await expect(service.ejecutarMetodoOdoo('sale.order', 'action_confirm', [1])).resolves.toBeNull();
    });
  });

  describe('Eventos del circuit breaker', () => {
    it('registra los seis eventos de ciclo de vida con su nivel de log', () => {
      const warn = jest.spyOn(service['logger'], 'warn').mockImplementation(() => undefined);
      const log = jest.spyOn(service['logger'], 'log').mockImplementation(() => undefined);
      const breaker: any = service['cbHttpGet'];

      for (const evento of ['open', 'halfOpen', 'close', 'fallback', 'timeout', 'reject']) {
        breaker.emit(evento);
      }

      expect(warn).toHaveBeenCalledTimes(4);
      expect(log).toHaveBeenCalledTimes(2);
      warn.mockRestore();
      log.mockRestore();
    });
  });
});