import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import * as https from 'https';

/**
 * Servicio que encapsula la integración con la API de Transfermovil
 * a través del gateway WSO2 de EnZona (api.enzona.net).
 *
 * La API de Transfermovil usa la misma autenticación OAuth2 que EnZona
 * (Consumer Key + Consumer Secret, grant_type=password) y el mismo host,
 * pero con basePath `/transfermovil/v1.0.0`.
 *
 * Endpoints:
 *   POST /transfermovil/v1.0.0/payments                       — Crear pago
 *   GET  /transfermovil/v1.0.0/payments/{merchant_op_id}      — Consultar pago
 *   POST /transfermovil/v1.0.0/payments/{transaction_uuid}/refunds — Crear devolución
 *   GET  /transfermovil/v1.0.0/refunds/{refund_id}             — Consultar devolución
 */
@Injectable()
export class TransfermovilService {
  private readonly logger = new Logger(TransfermovilService.name);
  private readonly baseUrl: string;
  private readonly paymentPath: string;
  private readonly consumerKey: string;
  private readonly consumerSecret: string;
  private readonly username: string;
  private readonly password: string;
  private readonly merchantUuid: string;
  private readonly http: AxiosInstance;

  private accessToken: string | null = null;
  private tokenExpiresAt = 0;
  private tokenPromise: Promise<string> | null = null;
  private static readonly MAX_RETRIES = 2;
  private static readonly RETRY_DELAY_MS = 1000;

  constructor() {
    const envBaseUrl = process.env.TRANSFERMOVIL_BASE_URL;
    if (envBaseUrl) {
      this.baseUrl = envBaseUrl.replace(/\/+$/, '');
    } else {
      this.baseUrl = process.env.ENZONA_BASE_URL?.replace(/\/+$/, '') ?? 'https://api.enzona.net';
    }

    this.paymentPath = (process.env.TRANSFERMOVIL_PAYMENT_PATH ?? '/transfermovil/v1.0.0/payments').trim();
    this.consumerKey = (process.env.TRANSFERMOVIL_CONSUMER_KEY ?? process.env.CONSUMER_KEY ?? process.env.ENZONA_API_KEY ?? '').trim();
    this.consumerSecret = (process.env.TRANSFERMOVIL_CONSUMER_SECRET ?? process.env.CONSUMER_SECRET ?? process.env.ENZONA_SECRET ?? '').trim();
    // Keep backward compatibility: Username/Password still available for grant_type=password
    this.username = (process.env.TRANSFERMOVIL_USERNAME ?? process.env.ENZONA_USERNAME ?? '').trim();
    this.password = (process.env.TRANSFERMOVIL_PASSWORD ?? process.env.ENZONA_PASSWORD ?? '').trim();
    this.merchantUuid = (process.env.TRANSFERMOVIL_MERCHANT_UUID ?? process.env.ENZONA_MERCHANT_UUID ?? '').trim();

    if (!this.consumerKey || !this.consumerSecret) {
      this.logger.error('TRANSFERMOVIL_CONSUMER_KEY/CONSUMER_KEY o TRANSFERMOVIL_CONSUMER_SECRET/CONSUMER_SECRET (o ENZONA_API_KEY/ENZONA_SECRET) no configuradas');
    }
    if (!this.username || !this.password) {
      this.logger.error('TRANSFERMOVIL_USERNAME/ENZONA_USERNAME o TRANSFERMOVIL_PASSWORD/ENZONA_PASSWORD no configuradas');
    }

    const rejectUnauthorized = process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED !== 'false'
      && process.env.ENZONA_REJECT_UNAUTHORIZED !== 'false';
    this.http = axios.create({
      // Axios tomaría HTTP(S)_PROXY del entorno; Transfermovil se alcanza directo.
      proxy: false,
      httpsAgent: new https.Agent({ rejectUnauthorized }),
      timeout: 30000,
      maxRedirects: 0,
    });
    if (!rejectUnauthorized) {
      this.logger.warn('Verificación SSL deshabilitada para Transfermovil');
    }

    this.logger.log(`Transfermovil config: baseUrl=${this.baseUrl}, paymentPath=${this.paymentPath}`);
  }

  private async obtenerAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.accessToken && now < this.tokenExpiresAt) {
      return this.accessToken;
    }
    if (this.tokenPromise) return this.tokenPromise;

    this.tokenPromise = this.refrescarToken();
    try {
      return await this.tokenPromise;
    } finally {
      this.tokenPromise = null;
    }
  }

  private async refrescarToken(): Promise<string> {
    try {
      const credentials = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString('base64');
      const scope = process.env.TRANSFERMOVIL_SCOPE ?? 'enzona_business_payment enzona_business_qr';

      // Determine auth flow: use new CONSUMER_KEY/CONSUMER_SECRET first, fallback to legacy USERNAME/PASSWORD
      const hasNewCredentials = this.consumerKey && this.consumerSecret;
      const hasLegacyCredentials = this.username && this.password;

      let body: string;
      if (hasNewCredentials) {
        // New flow: grant_type=client_credentials with Consumer Key + Consumer Secret
        body = new URLSearchParams({
          grant_type: 'client_credentials',
          scope,
        }).toString();
        this.logger.log('Solicitando token Transfermovil con grant_type=client_credentials');
      } else if (hasLegacyCredentials) {
        // Legacy flow: grant_type=password with Username + Password
        body = new URLSearchParams({
          grant_type: 'password',
          username: this.username,
          password: this.password,
          scope,
        }).toString();
        this.logger.warn('Usando grant_type=password (USERNAME/PASSWORD) - modo legado');
      } else {
        throw new Error('No hay credenciales válidas: define TRANSFERMOVIL_CONSUMER_KEY/CONSUMER_KEY y TRANSFERMOVIL_CONSUMER_SECRET/CONSUMER_SECRET o USERNAME/PASSWORD');
      }

      const response = await this.http.post(
        `${this.baseUrl}/token`,
        body,
        {
          headers: {
            Authorization: `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        },
      );

      this.accessToken = response.data.access_token;
      const expiresIn = response.data.expires_in ?? 3600;
      this.tokenExpiresAt = Date.now() + (expiresIn - 60) * 1000;

      this.logger.log('Token de acceso Transfermovil obtenido correctamente');
      return this.accessToken!;
    } catch (error) {
      this.accessToken = null;
      this.tokenExpiresAt = 0;
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(`Error al obtener token Transfermovil — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al autenticar con Transfermovil');
    }
  }

  private static isRetryableError(err: any): boolean {
    const status = err?.response?.status;
    const code = err?.code ?? err?.cause?.code;
    const msg = err?.message ?? '';
    return (
      status === 502 ||
      status === 503 ||
      status === 504 ||
      code === 'ECONNRESET' ||
      code === 'EPIPE' ||
      code === 'ETIMEDOUT' ||
      code === 'ECONNREFUSED' ||
      msg.includes('socket hang up')
    );
  }

  private static delay(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }

  private async conReintento<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: any;
    for (let attempt = 0; attempt <= TransfermovilService.MAX_RETRIES; attempt++) {
      try {
        return await fn();
      } catch (err: any) {
        lastError = err;
        if (attempt < TransfermovilService.MAX_RETRIES && TransfermovilService.isRetryableError(err)) {
          this.logger.warn(`Reintento ${attempt + 1}/${TransfermovilService.MAX_RETRIES} para petición Transfermovil: ${err.message ?? err.code}`);
          await TransfermovilService.delay(TransfermovilService.RETRY_DELAY_MS * (attempt + 1));
        } else {
          throw err;
        }
      }
    }
    throw lastError;
  }

  /**
   * Crear un pago en Transfermovil.
   * POST /transfermovil/v1.0.0/payments
   *
   * Payload: { description, currency, amount, items, merchant_op_id,
   *            invoice_number, return_url, cancel_url, terminal_id,
   *            merchant_uuid, valid_time, username }
   *
   * Response: { transaction_uuid, status_code, status_denom, links[], ... }
   */
  async crearPago(payload: any): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const token = await this.obtenerAccessToken();
        const url = `${this.baseUrl}${this.paymentPath}`;
        this.logger.log(`Creando pago Transfermovil en: ${url}`);
        this.logger.debug(`Payload enviado a Transfermovil: ${JSON.stringify(payload)}`);

        const response = await this.http.post(url, payload, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            ...(this.merchantUuid ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
          },
        });

        if (typeof response.data === 'string' || !response.data?.transaction_uuid) {
          this.logger.error(`Transfermovil respondió sin JSON válido: ${typeof response.data === 'string' ? response.data.substring(0, 200) : JSON.stringify(response.data).substring(0, 200)}`);
          throw new InternalServerErrorException('Transfermovil no devolvió una respuesta válida de pago');
        }

        this.logger.log(`Pago Transfermovil creado exitosamente: tx=${response.data.transaction_uuid}, status=${response.data.status_denom}`);
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(`Error al crear pago Transfermovil — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al crear el pago con Transfermovil');
    }
  }

  /**
   * Consultar estado de un pago en Transfermovil.
   * GET /transfermovil/v1.0.0/payments/{merchant_op_id}
   */
  async obtenerEstadoPago(merchantOpId: string): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const token = await this.obtenerAccessToken();
        const url = `${this.baseUrl}${this.paymentPath}/${merchantOpId}`;
        this.logger.log(`Consultando estado Transfermovil: ${url}`);

        const response = await this.http.get(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      this.logger.error(`Error al consultar pago Transfermovil — status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al consultar el pago con Transfermovil');
    }
  }

  /**
   * Crear una devolución en Transfermovil.
   * POST /transfermovil/v1.0.0/payments/{transaction_uuid}/refunds
   */
  async crearDevolucion(transactionUuid: string, payload: any): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const token = await this.obtenerAccessToken();
        const url = `${this.baseUrl}${this.paymentPath}/${transactionUuid}/refunds`;
        this.logger.log(`Creando devolución Transfermovil: ${url}`);

        const response = await this.http.post(url, payload, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      this.logger.error(`Error al crear devolución Transfermovil — status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al crear la devolución con Transfermovil');
    }
  }

  /**
   * Consultar una devolución en Transfermovil.
   * GET /transfermovil/v1.0.0/refunds/{refund_id}
   */
  async obtenerDevolucion(refundId: string): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const token = await this.obtenerAccessToken();
        const url = `${this.baseUrl}/transfermovil/v1.0.0/refunds/${refundId}`;
        this.logger.log(`Consultando devolución Transfermovil: ${url}`);

        const response = await this.http.get(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      this.logger.error(`Error al consultar devolución Transfermovil — status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al consultar la devolución con Transfermovil');
    }
  }

  /**
   * Validar firma HMAC del webhook de Transfermovil.
   * Usa el mismo algoritmo que EnZona (HMAC-SHA256 con consumer_secret).
   */
  validarFirma(rawBody: string, signature: string): boolean {
    const hmac = crypto.createHmac('sha256', this.consumerSecret);
    hmac.update(rawBody);
    const digest = hmac.digest('hex');
    try {
      const sig = signature.replace(/^sha256=/i, '').replace(/^sha512=/i, '');
      const digestBuf = Buffer.from(digest);
      const sigBuf = Buffer.from(sig);
      if (digestBuf.length !== sigBuf.length) {
        this.logger.warn(`Firma HMAC Transfermovil con longitud diferente: digest=${digestBuf.length}, signature=${sigBuf.length}`);
        return false;
      }
      const valida = crypto.timingSafeEqual(digestBuf, sigBuf);
      if (!valida) {
        this.logger.warn('Firma HMAC de webhook Transfermovil no válida');
      }
      return valida;
    } catch {
      this.logger.warn('Firma HMAC de webhook Transfermovil con formato inválido');
      return false;
    }
  }
}
