import { Test, TestingModule } from '@nestjs/testing';
import { CircuitBreakerService } from './circuit-breaker.service';
import { OdooService } from '@project/odoo-client';
import { IEnzonaService } from './interfaces/enzona-service.interface';
import { ITransfermovilService } from './interfaces/transfermovil-service.interface';

// Mock de Opossum (CircuitBreaker)
const mockFire = jest.fn();
const mockFallback = jest.fn().mockReturnThis();
const mockOn = jest.fn().mockReturnThis();
const mockBreakers: Array<{
  nombre?: string;
  action?: (...args: any[]) => any;
  fallbackHandler?: (err: unknown) => unknown;
  listeners?: Record<string, () => void>;
}> = [];

jest.mock('opossum', () => {
  const MockCircuitBreaker = jest.fn().mockImplementation(
    (action: unknown, options?: { name?: string }) => {
      const breaker = {
        nombre: options?.name,
        action: action as (...args: any[]) => any,
        fire: mockFire,
        fallback: mockFallback,
        on: mockOn,
        listeners: {} as Record<string, () => void>,
      };
      mockBreakers.push(breaker);
      return breaker;
    },
  );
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
    mockOn.mockImplementation(function (this: any, evento: string, handler: () => void) {
      this.listeners[evento] = handler;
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

    it('el fallback del QR del comercio tolera un error sin mensaje', () => {
      const breaker = mockBreakers.find((b) => b.nombre === 'EnzonaQRComercio');
      const spy = jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);

      const resultado = breaker!.fallbackHandler!(undefined) as Record<string, unknown>;

      expect(resultado.detalle).toBe('error desconocido');
      spy.mockRestore();
    });
  });

  describe('Métodos públicos adicionales', () => {
    it('obtenerQRComercioEnzona dispara su circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ code: 'qr' });
      await expect(
        service.obtenerQRComercioEnzona({ amount: 10, vendorIdentityCode: 'V1' }),
      ).resolves.toEqual({ code: 'qr' });
      expect(mockFire).toHaveBeenCalledWith({ amount: 10, vendorIdentityCode: 'V1' });
    });

    it('consultarEstadoQREnzona dispara su circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ status: 'paid' });
      await expect(service.consultarEstadoQREnzona('qr-1')).resolves.toEqual({ status: 'paid' });
      expect(mockFire).toHaveBeenCalledWith('qr-1');
    });

    it('listarPagosEnzona dispara su circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ items: [] });
      await expect(service.listarPagosEnzona({ limit: 5 })).resolves.toEqual({ items: [] });
      expect(mockFire).toHaveBeenCalledWith({ limit: 5 });
    });

    it('completarPagoEnzona dispara su circuit breaker', async () => {
      mockFire.mockResolvedValueOnce({ ok: true });
      await expect(service.completarPagoEnzona('tx-1')).resolves.toEqual({ ok: true });
      expect(mockFire).toHaveBeenCalledWith('tx-1');
    });

    it('refund dispara su circuit breaker con opciones', async () => {
      mockFire.mockResolvedValueOnce({ refunded: true });
      await expect(service.refund('tx-1', { amount: 50 })).resolves.toEqual({ refunded: true });
      expect(mockFire).toHaveBeenCalledWith('tx-1', { amount: 50 });
    });
  });

  describe('Acciones internas de cada circuit breaker', () => {
    const accion = (nombre: string) => {
      const breaker = mockBreakers.find((b) => b.nombre === nombre);
      expect(breaker?.action).toBeDefined();
      return breaker!.action!;
    };

    beforeEach(() => {
      Object.values(mockEnzonaService).forEach((fn) => (fn as jest.Mock).mockReset());
      Object.values(mockTransfermovilService).forEach((fn) => (fn as jest.Mock).mockReset());
      Object.values(mockOdooService).forEach((fn: any) => fn.mockReset());
    });

    it('las acciones de EnZona delegan en IEnzonaService', async () => {
      mockEnzonaService.crearPago.mockResolvedValue({ ok: 'pago' });
      mockEnzonaService.crearPagoQR.mockResolvedValue({ ok: 'qr' });
      mockEnzonaService.obtenerQRComercio.mockResolvedValue({ code: 'c' });
      mockEnzonaService.obtenerEstadoPago.mockResolvedValue({ status: 'paid' });
      mockEnzonaService.consultarEstadoQR.mockResolvedValue({ status: 'qr-paid' });
      mockEnzonaService.listarPagos.mockResolvedValue({ items: [1] });
      mockEnzonaService.completarPago.mockResolvedValue({ ok: true });
      mockEnzonaService.refund.mockResolvedValue({ refunded: true });
      mockEnzonaService.validarFirma.mockReturnValue(true);

      await expect(accion('EnzonaCrearPago')({ amount: 1 })).resolves.toEqual({ ok: 'pago' });
      await expect(accion('EnzonaCrearPagoQR')({ amount: 2 })).resolves.toEqual({ ok: 'qr' });
      await expect(accion('EnzonaQRComercio')({ amount: 3 })).resolves.toEqual({ code: 'c' });
      await expect(accion('EnzonaObtenerEstado')('p-1')).resolves.toEqual({ status: 'paid' });
      await expect(accion('EnzonaConsultarEstadoPago')('tx-1')).resolves.toEqual({ status: 'paid' });
      await expect(accion('EnzonaConsultarEstadoQR')('qr-1')).resolves.toEqual({ status: 'qr-paid' });
      await expect(accion('EnzonaListarPagos')({ limit: 1 })).resolves.toEqual({ items: [1] });
      await expect(accion('EnzonaCompletarPago')('tx-2')).resolves.toEqual({ ok: true });
      await expect(accion('EnzonaRefund')('tx-3', { amount: 10 })).resolves.toEqual({ refunded: true });
      await expect(accion('EnzonaValidarFirma')('body', 'sig')).resolves.toBe(true);

      expect(mockEnzonaService.crearPago).toHaveBeenCalledWith({ amount: 1 });
      expect(mockEnzonaService.obtenerQRComercio).toHaveBeenCalledWith({ amount: 3 });
      expect(mockEnzonaService.obtenerEstadoPago).toHaveBeenCalledWith('p-1');
      expect(mockEnzonaService.obtenerEstadoPago).toHaveBeenCalledWith('tx-1');
      expect(mockEnzonaService.consultarEstadoQR).toHaveBeenCalledWith('qr-1');
      expect(mockEnzonaService.listarPagos).toHaveBeenCalledWith({ limit: 1 });
      expect(mockEnzonaService.completarPago).toHaveBeenCalledWith('tx-2');
      expect(mockEnzonaService.refund).toHaveBeenCalledWith('tx-3', { amount: 10 });
      expect(mockEnzonaService.validarFirma).toHaveBeenCalledWith('body', 'sig');
    });

    it('las acciones de Transfermovil delegan en ITransfermovilService', async () => {
      mockTransfermovilService.crearPago.mockResolvedValue({ ok: 'tm' });
      mockTransfermovilService.obtenerEstadoPago.mockResolvedValue({ status: 'paid' });
      mockTransfermovilService.validarFirma.mockReturnValue(true);

      await expect(accion('TransfermovilCrearPago')({ amount: 1 })).resolves.toEqual({ ok: 'tm' });
      await expect(accion('TransfermovilObtenerEstado')('op-1')).resolves.toEqual({ status: 'paid' });
      await expect(accion('TransfermovilValidarFirma')('body', 'sig')).resolves.toBe(true);

      expect(mockTransfermovilService.crearPago).toHaveBeenCalledWith({ amount: 1 });
      expect(mockTransfermovilService.obtenerEstadoPago).toHaveBeenCalledWith('op-1');
      expect(mockTransfermovilService.validarFirma).toHaveBeenCalledWith('body', 'sig');
    });

    it('las acciones de Odoo delegan en OdooService', async () => {
      mockOdooService.createRecord.mockResolvedValue(7);
      mockOdooService.searchRead.mockResolvedValue([{ id: 1 }]);
      mockOdooService.updateRecord.mockResolvedValue(true);

      await expect(accion('OdooCreateRecord')('res.partner', { name: 'A' })).resolves.toBe(7);
      await expect(accion('OdooSearchRead')('res.partner', [])).resolves.toEqual([{ id: 1 }]);
      await expect(accion('OdooUpdateRecord')('res.partner', 7, { name: 'B' })).resolves.toBe(true);

      expect(mockOdooService.createRecord).toHaveBeenCalledWith('res.partner', { name: 'A' });
      expect(mockOdooService.searchRead).toHaveBeenCalledWith('res.partner', []);
      expect(mockOdooService.updateRecord).toHaveBeenCalledWith('res.partner', 7, { name: 'B' });
    });
  });

  describe('Fallbacks de todos los circuit breakers', () => {
    const fallback = (nombre: string) => {
      const breaker = mockBreakers.find((b) => b.nombre === nombre);
      expect(breaker?.fallbackHandler).toBeDefined();
      return breaker!.fallbackHandler!;
    };

    it('devuelve el objeto de indisponibilidad en los fallbacks de escritura', () => {
      for (const nombre of [
        'EnzonaCrearPago',
        'EnzonaCrearPagoQR',
        'EnzonaCompletarPago',
        'EnzonaRefund',
        'TransfermovilCrearPago',
      ]) {
        const resultado = fallback(nombre)(new Error('caído')) as Record<string, unknown>;
        expect(resultado.error).toBe(true);
        expect(resultado.circuito).toBe('abierto');
      }
    });

    it('el fallback de EnzonaCrearPagoQR incluye el detalle del error real', () => {
      const error = new Error(
        'Fallo al crear el pago QR con EnZona: HTTP 401 (fault 900901: Invalid Credentials)',
      );
      const resultado = fallback('EnzonaCrearPagoQR')(error) as Record<string, unknown>;

      expect(resultado.error).toBe(true);
      expect(resultado.detalle).toBe(error.message);
      expect(resultado.mensaje).toContain('HTTP 401');
      expect(resultado.mensaje).toContain('900901');
      expect(resultado.message).toContain('Invalid Credentials');
    });

    it('devuelve null en los fallbacks de lectura', () => {
      for (const nombre of [
        'EnzonaObtenerEstado',
        'EnzonaConsultarEstadoPago',
        'EnzonaConsultarEstadoQR',
        'EnzonaListarPagos',
        'TransfermovilObtenerEstado',
        'OdooCreateRecord',
      ]) {
        expect(fallback(nombre)(new Error('caído'))).toBeNull();
      }
    });

    it('devuelve false en los fallbacks de validación de firma', () => {
      expect(fallback('EnzonaValidarFirma')(new Error('x'))).toBe(false);
      expect(fallback('TransfermovilValidarFirma')(new Error('x'))).toBe(false);
    });

    it('devuelve [] en la búsqueda Odoo y undefined en la actualización', () => {
      expect(fallback('OdooSearchRead')(new Error('x'))).toEqual([]);
      expect(fallback('OdooUpdateRecord')(new Error('x'))).toBeUndefined();
    });
  });

  describe('Logging de eventos del circuit breaker', () => {
    it('registra los seis eventos de ciclo de vida', () => {
      const breaker = mockBreakers[0];
      const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
      const log = jest.spyOn((service as any).logger, 'log').mockImplementation(() => undefined);

      for (const evento of ['open', 'halfOpen', 'close', 'fallback', 'timeout', 'reject']) {
        expect(typeof breaker.listeners?.[evento]).toBe('function');
        breaker.listeners![evento]();
      }

      expect(warn).toHaveBeenCalledTimes(4);
      expect(log).toHaveBeenCalledTimes(2);
      warn.mockRestore();
      log.mockRestore();
    });
  });
});