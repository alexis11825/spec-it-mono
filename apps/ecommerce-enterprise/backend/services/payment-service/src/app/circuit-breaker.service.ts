import { Injectable, Logger, Inject } from '@nestjs/common';
import CircuitBreaker from 'opossum';
import { OdooService } from '@project/odoo-client';
import { IEnzonaService } from './interfaces/enzona-service.interface';
import { ITransfermovilService } from './interfaces/transfermovil-service.interface';

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);

  private readonly enzonaCrearPago: CircuitBreaker<any, any>;
  private readonly enzonaCrearPagoQR: CircuitBreaker<any, any>;
  private readonly enzonaQRComercio: CircuitBreaker<any, any>;
  private readonly enzonaObtenerEstado: CircuitBreaker<any, any>;
  private readonly enzonaConsultarEstadoPago: CircuitBreaker<any, any>;
  private readonly enzonaConsultarEstadoQR: CircuitBreaker<any, any>;
  private readonly enzonaListarPagos: CircuitBreaker<any, any>;
  private readonly enzonaCompletarPago: CircuitBreaker<any, any>;
  private readonly enzonaRefund: CircuitBreaker<any, any>;
  private readonly enzonaValidarFirma: CircuitBreaker<any, any>;
  private readonly tmCrearPago: CircuitBreaker<any, any>;
  private readonly tmObtenerEstado: CircuitBreaker<any, any>;
  private readonly tmValidarFirma: CircuitBreaker<any, any>;
  private readonly odooCreateRecord: CircuitBreaker<any, any>;
  private readonly odooSearchRead: CircuitBreaker<any, any>;
  private readonly odooUpdateRecord: CircuitBreaker<any, any>;

  constructor(
    @Inject('ENZONA_SERVICE') private readonly enzona: IEnzonaService,
    @Inject('TRANSFERMOVIL_SERVICE') private readonly tm: ITransfermovilService,
    private readonly odoo: OdooService,
  ) {
    const opts: CircuitBreaker.Options = {
      timeout: 30000,
      errorThresholdPercentage: 60,
      resetTimeout: 60000,
      volumeThreshold: 5,
    };

    // EnZona
    this.enzonaCrearPago = new CircuitBreaker(
      async (payload: Record<string, unknown>) => {
        this.logger.log(`[CircuitBreaker] Enzona crear pago endpoint: ${this.enzona['baseUrl']}${this.enzona['paymentPath']}`);
        this.logger.debug(`[CircuitBreaker] Payload Enzona: ${JSON.stringify(payload)}`);
        return this.enzona.crearPago(payload);
      },
      { ...opts, name: 'EnzonaCrearPago' },
    );
    this.enzonaCrearPago.fallback(() => ({
      error: true,
      mensaje: 'Servicio de pagos EnZona no disponible temporalmente',
      message: 'Servicio de pagos EnZona no disponible temporalmente',
      circuito: 'abierto',
    }));
    this.registrarEventos(this.enzonaCrearPago);

    this.enzonaCrearPagoQR = new CircuitBreaker(
      (payload: Record<string, unknown>) => this.enzona.crearPagoQR(payload),
      { ...opts, name: 'EnzonaCrearPagoQR' },
    );
    this.enzonaCrearPagoQR.fallback((error: Error) => {
      const detalle = error?.message ?? 'error desconocido';
      this.logger.error(`Circuit Breaker [EnzonaCrearPagoQR] fallback: ${detalle}`);
      return {
        error: true,
        mensaje: `Servicio QR de EnZona no disponible temporalmente: ${detalle}`,
        message: `Servicio QR de EnZona no disponible temporalmente: ${detalle}`,
        detalle,
        circuito: 'abierto',
      };
    });
    this.registrarEventos(this.enzonaCrearPagoQR);

    // QR estático del comercio (GET /payments/vendor/code) — sin QRAPI
    this.enzonaQRComercio = new CircuitBreaker(
      (params?: any) => this.enzona.obtenerQRComercio(params),
      { ...opts, name: 'EnzonaQRComercio' },
    );
    this.enzonaQRComercio.fallback((error: Error) => {
      const detalle = error?.message ?? 'error desconocido';
      this.logger.error(`Circuit Breaker [EnzonaQRComercio] fallback: ${detalle}`);
      return {
        error: true,
        mensaje: 'Servicio de QR estático de EnZona no disponible temporalmente',
        message: 'Servicio de QR estático de EnZona no disponible temporalmente',
        detalle,
        circuito: 'abierto',
      };
    });
    this.registrarEventos(this.enzonaQRComercio);

    this.enzonaObtenerEstado = new CircuitBreaker(
      async (paymentId: string) => {
        this.logger.log(`[CircuitBreaker] Enzona consultar estado endpoint: ${this.enzona['baseUrl']}${this.enzona['paymentPath']}/${paymentId}`);
        return this.enzona.obtenerEstadoPago(paymentId);
      },
      { ...opts, name: 'EnzonaObtenerEstado' },
    );
    this.enzonaObtenerEstado.fallback(() => null);
    this.registrarEventos(this.enzonaObtenerEstado);

    // Consultar estado real del pago en EnZona (GET /payments/{id})
    this.enzonaConsultarEstadoPago = new CircuitBreaker(
      async (transactionId: string) => {
        this.logger.log(`[CircuitBreaker] Enzona consultar estado endpoint: ${this.enzona['baseUrl']}${this.enzona['paymentPath']}/${transactionId}`);
        return this.enzona.obtenerEstadoPago(transactionId);
      },
      { ...opts, name: 'EnzonaConsultarEstadoPago' },
    );
    this.enzonaConsultarEstadoPago.fallback(() => null);

    this.registrarEventos(this.enzonaConsultarEstadoPago);

    // Consultar estado de un QR de pago (GET /qr/{qr_code}) — QRAPI de EnZona
    this.enzonaConsultarEstadoQR = new CircuitBreaker(
      async (qrCode: string) => {
        this.logger.log(`[CircuitBreaker] Enzona consultar estado QR endpoint: ${this.enzona['baseUrl']}${(this.enzona as any)['qrStatusPath']}/${qrCode}`);
        return this.enzona.consultarEstadoQR(qrCode);
      },
      { ...opts, name: 'EnzonaConsultarEstadoQR' },
    );
    this.enzonaConsultarEstadoQR.fallback(() => null);
    this.registrarEventos(this.enzonaConsultarEstadoQR);

    // Listar pagos del comercio (GET /payments) — permite reconciliar el
    // transaction_uuid real de los pagos QR, que la QRAPI no devuelve.
    this.enzonaListarPagos = new CircuitBreaker(
      async (params?: Record<string, unknown>) => {
        this.logger.log(`[CircuitBreaker] Enzona listar pagos endpoint: ${this.enzona['baseUrl']}${this.enzona['paymentPath']}`);
        return this.enzona.listarPagos(params as any);
      },
      { ...opts, name: 'EnzonaListarPagos' },
    );
    this.enzonaListarPagos.fallback(() => null);
    this.registrarEventos(this.enzonaListarPagos);

    // Completar pago ya confirmado (POST /payments/{id}/complete)
    this.enzonaCompletarPago = new CircuitBreaker(
      async (transactionId: string) => {
        this.logger.log(`[CircuitBreaker] Enzona completar pago endpoint: ${this.enzona['baseUrl']}${this.enzona['paymentPath']}/${transactionId}/complete`);
        return this.enzona.completarPago(transactionId);
      },
      { ...opts, name: 'EnzonaCompletarPago' },
    );
    this.enzonaCompletarPago.fallback(() => ({
      error: true,
      mensaje: 'Servicio de completación de pago EnZona no disponible temporalmente',
      message: 'Servicio de completación de pago EnZona no disponible temporalmente',
      circuito: 'abierto',
    }));
    this.registrarEventos(this.enzonaCompletarPago);

    // Refund (POST /payments/{transaction_uuid}/refund)
    this.enzonaRefund = new CircuitBreaker(
      async (transactionId: string, options?: { amount?: number | string; description?: string }) => {
        this.logger.log(`[CircuitBreaker] Enzona refund endpoint: ${this.enzona['baseUrl']}${this.enzona['paymentPath']}/${transactionId}/refund`);
        return this.enzona.refund(transactionId, options);
      },
      { ...opts, name: 'EnzonaRefund' },
    );
    this.enzonaRefund.fallback(() => ({
      error: true,
      mensaje: 'Servicio de pagos no disponible temporalmente',
      message: 'Servicio de pagos no disponible temporalmente',
      circuito: 'abierto',
    }));
    this.registrarEventos(this.enzonaRefund);

    this.enzonaValidarFirma = new CircuitBreaker(
      async (body: string, sig: string) => this.enzona.validarFirma(body, sig),
      { ...opts, name: 'EnzonaValidarFirma' },
    );
    this.enzonaValidarFirma.fallback(() => false);
    this.registrarEventos(this.enzonaValidarFirma);

    // Transfermovil
    this.tmCrearPago = new CircuitBreaker(
      (payload: Record<string, unknown>) => this.tm.crearPago(payload),
      { ...opts, name: 'TransfermovilCrearPago' },
    );
    this.tmCrearPago.fallback(() => ({
      error: true,
      mensaje: 'Servicio de pagos Transfermovil no disponible temporalmente',
      message: 'Servicio de pagos Transfermovil no disponible temporalmente',
      circuito: 'abierto',
    }));
    this.registrarEventos(this.tmCrearPago);

    this.tmObtenerEstado = new CircuitBreaker(
      (merchantOpId: string) => this.tm.obtenerEstadoPago(merchantOpId),
      { ...opts, name: 'TransfermovilObtenerEstado' },
    );
    this.tmObtenerEstado.fallback(() => null);
    this.registrarEventos(this.tmObtenerEstado);

    this.tmValidarFirma = new CircuitBreaker(
      async (body: string, sig: string) => this.tm.validarFirma(body, sig),
      { ...opts, name: 'TransfermovilValidarFirma' },
    );
    this.tmValidarFirma.fallback(() => false);
    this.registrarEventos(this.tmValidarFirma);

    // Odoo
    this.odooCreateRecord = new CircuitBreaker(
      (model: string, data: Record<string, unknown>) => this.odoo.createRecord(model, data),
      { ...opts, name: 'OdooCreateRecord' },
    );
    this.odooCreateRecord.fallback(() => null);
    this.registrarEventos(this.odooCreateRecord);

    this.odooSearchRead = new CircuitBreaker(
      (model: string, domain: unknown[]) => this.odoo.searchRead(model, domain),
      { ...opts, name: 'OdooSearchRead' },
    );
    this.odooSearchRead.fallback(() => []);
    this.registrarEventos(this.odooSearchRead);

    this.odooUpdateRecord = new CircuitBreaker(
      (model: string, id: number, data: Record<string, unknown>) => this.odoo.updateRecord(model, id, data),
      { ...opts, name: 'OdooUpdateRecord' },
    );
    this.odooUpdateRecord.fallback(() => undefined);
    this.registrarEventos(this.odooUpdateRecord);
  }

  /** Crear pago en EnZona con circuit breaker */
  async crearPagoEnzona(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.enzonaCrearPago.fire(payload) as Promise<Record<string, unknown>>;
  }

  /** Crear pago QR en EnZona con circuit breaker */
  async crearPagoQREnzona(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.enzonaCrearPagoQR.fire(payload) as Promise<Record<string, unknown>>;
  }

  /** Obtener el QR estático del comercio en EnZona con circuit breaker */
  async obtenerQRComercioEnzona(params?: {
    fundingSourceUuid?: string;
    amount?: number | string;
    vendorIdentityCode?: string;
    description?: string;
    currency?: string;
    paymentPassword?: string;
  }): Promise<Record<string, unknown>> {
    return this.enzonaQRComercio.fire(params) as Promise<Record<string, unknown>>;
  }

  /** Validar firma HMAC de EnZona con circuit breaker */
  async validarFirmaEnzona(body: string, signature: string): Promise<boolean> {
    return this.enzonaValidarFirma.fire(body, signature) as Promise<boolean>;
  }

  /** Crear registro en Odoo con circuit breaker */
  async crearRegistroOdoo(model: string, data: Record<string, unknown>): Promise<unknown> {
    return this.odooCreateRecord.fire(model, data);
  }

  /** Buscar/leer registros en Odoo con circuit breaker */
  async buscarRegistrosOdoo(model: string, domain: unknown[]): Promise<unknown[]> {
    return this.odooSearchRead.fire(model, domain) as Promise<unknown[]>;
  }

  /** Actualizar registro en Odoo con circuit breaker */
  async actualizarRegistroOdoo(model: string, id: number, data: Record<string, unknown>): Promise<void> {
    await this.odooUpdateRecord.fire(model, id, data);
  }

  /** Consultar estado de pago en EnZona (GET /payments/{id}) con circuit breaker */
  async consultarEstadoEnzona(transactionId: string): Promise<Record<string, unknown> | null> {
    return this.enzonaObtenerEstado.fire(transactionId) as Promise<Record<string, unknown> | null>;
  }

  /** Consultar estado de un QR en EnZona (GET /qr/{qr_code}) con circuit breaker */
  async consultarEstadoQREnzona(qrCode: string): Promise<Record<string, unknown> | null> {
    return this.enzonaConsultarEstadoQR.fire(qrCode) as Promise<Record<string, unknown> | null>;
  }

  /** Listar pagos en EnZona (GET /payments) con circuit breaker. */
  async listarPagosEnzona(params?: {
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
    statusFilter?: string;
  }): Promise<Record<string, unknown> | null> {
    return this.enzonaListarPagos.fire(params) as Promise<Record<string, unknown> | null>;
  }

  /** Completa un pago ya confirmado en EnZona (POST /payments/{id}/complete) con circuit breaker. */
  async completarPagoEnzona(transactionId: string): Promise<Record<string, unknown>> {
    return this.enzonaCompletarPago.fire(transactionId) as Promise<Record<string, unknown>>;
  }

  /** Solicita un reembolso de pago en EnZona (POST /payments/{transaction_uuid}/refund) con circuit breaker. */
  async refund(
    transactionId: string,
    options?: { amount?: number | string; description?: string },
  ): Promise<Record<string, unknown>> {
    return this.enzonaRefund.fire(transactionId, options) as Promise<Record<string, unknown>>;
  }

  /** Crear pago en Transfermovil con circuit breaker */
  async crearPagoTransfermovil(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.tmCrearPago.fire(payload) as Promise<Record<string, unknown>>;
  }

  /** Consultar estado de pago en Transfermovil con circuit breaker */
  async consultarEstadoTransfermovil(merchantOpId: string): Promise<Record<string, unknown> | null> {
    return this.tmObtenerEstado.fire(merchantOpId) as Promise<Record<string, unknown> | null>;
  }

  /** Validar firma HMAC de Transfermovil con circuit breaker */
  async validarFirmaTransfermovil(body: string, signature: string): Promise<boolean> {
    return this.tmValidarFirma.fire(body, signature) as Promise<boolean>;
  }

  /** Registra listeners de eventos del circuit breaker para logging */
  private registrarEventos(cb: CircuitBreaker<any, any>) {
    cb.on('open', () => this.logger.warn(`Circuit Breaker [${cb.name}] ABIERTO`));
    cb.on('halfOpen', () => this.logger.log(`Circuit Breaker [${cb.name}] MEDIO-ABIERTO`));
    cb.on('close', () => this.logger.log(`Circuit Breaker [${cb.name}] CERRADO`));
    cb.on('fallback', () => this.logger.warn(`Circuit Breaker [${cb.name}] usando FALLBACK`));
    cb.on('timeout', () => this.logger.warn(`Circuit Breaker [${cb.name}] TIMEOUT`));
    cb.on('reject', () => this.logger.warn(`Circuit Breaker [${cb.name}] RECHAZADO (circuito abierto)`));
  }
}
