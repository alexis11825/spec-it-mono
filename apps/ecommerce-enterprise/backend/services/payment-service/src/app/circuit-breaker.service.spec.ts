import { Test, TestingModule } from '@nestjs/testing';
import { CircuitBreakerService } from './circuit-breaker.service';
import { OdooService } from '@project/odoo-client';
import { IEnzonaService } from './interfaces/enzona-service.interface';
import { ITransfermovilService } from './interfaces/transfermovil-service.interface';

// Mock de Opossum (CircuitBreaker)
const mockFire = jest.fn();
const mockFallback = jest.fn().mockReturnThis();
const mockOn = jest.fn().mockReturnThis();
const mockBreakers: Array<{ nombre?: string; fallbackHandler?: (err: unknown) => unknown }> = [];

jest.mock('opossum', () => {
  const MockCircuitBreaker = jest.fn().mockImplementation((_action: unknown, options?: { name?: string }) => {
    const breaker = {
      nombre: options?.name,
      fire: mockFire,
      fallback: mockFallback,
      on: mockOn,
    };
    mockBreakers.push(breaker);
    return breaker;
  });
  return {
    __esModule: true,
    default: MockCircuitBreaker,
  };
});

describe('CircuitBreakerService', () => {
  let service: CircuitBreakerService;

  const mockEnzonaService: jest.Mocked<IEnzonaService> = {
    crearPago: jest.fn(),
    crearPagoQR: jest.fn(),
    obtenerQRComercio: jest.fn(),
    obtenerEstadoPago: jest.fn(),
    consultarEstadoPago: jest.fn(),
    consultarEstadoQR: jest.fn(),
    listarPagos: jest.fn(),
    completarPago: jest.fn(),
    validarFirma: jest.fn(),
    refund: jest.fn(),
  };

  const mockTransfermovilService: jest.Mocked<ITransfermovilService> = {
    crearPago: jest.fn(),
    obtenerEstadoPago: jest.fn(),
    crearDevolucion: jest.fn(),
    obtenerDevolucion: jest.fn(),
    validarFirma: jest.fn(),
  };

  const mockOdooService = {
    createRecord: jest.fn(),
    searchRead: jest.fn(),
    updateRecord: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockBreakers.length = 0;
    mockFallback.mockImplementation(function (this: any, handler: (err: unknown) => unknown) {
      this.fallbackHandler = handler;
      return this;
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CircuitBreakerService,
        { provide: 'ENZONA_SERVICE', useValue: mockEnzonaService },
        { provide: 'TRANSFERMOVIL_SERVICE', useValue: mockTransfermovilService },
        { provide: OdooService, useValue: mockOdooService },
      ],
    }).compile();

    service = module.get<CircuitBreakerService>(CircuitBreakerService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debe inicializar los circuit breakers con fallbacks y eventos al construirse', () => {
    // Verificamos que se crearon los 16 circuit breakers (incluye QR estático,
    // consultarEstadoQR y listarPagos)
    const OpossumMock = jest.requireMock('opossum').default;
    expect(OpossumMock).toHaveBeenCalledTimes(16);

    // Verificamos que se registraron los eventos para cada uno
    expect(mockOn).toHaveBeenCalledTimes(96); // 6 eventos por cada uno de los 16 CBs
  });

  describe('EnZona', () => {
    it('crearPagoEnzona debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ success: true });
      const payload = { amount: 100 };
      const result = await service.crearPagoEnzona(payload);
      
      expect(mockFire).toHaveBeenCalledWith(payload);
      expect(result).toEqual({ success: true });
    });

    it('crearPagoQREnzona debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ qr: 'code' });
      const payload = { amount: 200 };
      const result = await service.crearPagoQREnzona(payload);
      
      expect(mockFire).toHaveBeenCalledWith(payload);
      expect(result).toEqual({ qr: 'code' });
    });

    it('consultarEstadoEnzona debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ status: 'paid' });
      const result = await service.consultarEstadoEnzona('trx-123');
      
      expect(mockFire).toHaveBeenCalledWith('trx-123');
      expect(result).toEqual({ status: 'paid' });
    });

    it('validarFirmaEnzona debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce(true);
      const result = await service.validarFirmaEnzona('body', 'sig');
      
      expect(mockFire).toHaveBeenCalledWith('body', 'sig');
      expect(result).toBe(true);
    });
  });

  describe('Transfermovil', () => {
    it('crearPagoTransfermovil debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ success: true });
      const payload = { amount: 300 };
      const result = await service.crearPagoTransfermovil(payload);
      
      expect(mockFire).toHaveBeenCalledWith(payload);
      expect(result).toEqual({ success: true });
    });

    it('consultarEstadoTransfermovil debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce(null);
      const result = await service.consultarEstadoTransfermovil('op-456');
      
      expect(mockFire).toHaveBeenCalledWith('op-456');
      expect(result).toBeNull();
    });

    it('validarFirmaTransfermovil debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce(false);
      const result = await service.validarFirmaTransfermovil('body', 'sig');
      
      expect(mockFire).toHaveBeenCalledWith('body', 'sig');
      expect(result).toBe(false);
    });
  });

  describe('Odoo', () => {
    it('crearRegistroOdoo debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce(1);
      const result = await service.crearRegistroOdoo('res.partner', { name: 'Test' });
      
      expect(mockFire).toHaveBeenCalledWith('res.partner', { name: 'Test' });
      expect(result).toBe(1);
    });

    it('buscarRegistrosOdoo debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce([{ id: 1 }]);
      const result = await service.buscarRegistrosOdoo('res.partner', []);
      
      expect(mockFire).toHaveBeenCalledWith('res.partner', []);
      expect(result).toEqual([{ id: 1 }]);
    });

    it('actualizarRegistroOdoo debe disparar el circuit breaker', async () => {
      mockFire.mockResolvedValueOnce(undefined);
      await service.actualizarRegistroOdoo('res.partner', 1, { name: 'Updated' });
      
      expect(mockFire).toHaveBeenCalledWith('res.partner', 1, { name: 'Updated' });
    });
  });

  describe('Manejo de Fallbacks (Circuit Breaker Abierto)', () => {
    // Al forzar un error en fire, Opossum normally llamaría al fallback. 
    // Como mockeamos Opossum, probamos que los fallbacks fueron registrados.
    it('debe registrar fallbacks para los circuit breakers', () => {
      // Aseguramos que durante la construcción se llamó a fallback
      // 16 circuit breakers creados -> 16 fallbacks registrados
      expect(mockFallback).toHaveBeenCalledTimes(16);
    });

    it('el fallback del QR del comercio expone el error original', () => {
      const breaker = mockBreakers.find((b) => b.nombre === 'EnzonaQRComercio');
      expect(breaker?.fallbackHandler).toBeDefined();

      const spy = jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);
      const resultado = breaker!.fallbackHandler!(
        new Error('Fallo al obtener el QR estático del comercio con EnZona (HTTP 404)'),
      ) as Record<string, unknown>;

      expect(resultado).toMatchObject({
        error: true,
        detalle: 'Fallo al obtener el QR estático del comercio con EnZona (HTTP 404)',
      });
      expect(spy).toHaveBeenCalledWith(
        expect.stringContaining('Fallo al obtener el QR estático del comercio con EnZona (HTTP 404)'),
      );
      spy.mockRestore();
    });
  });
});