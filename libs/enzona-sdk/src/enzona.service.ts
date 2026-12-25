import {
  Injectable,
  Logger,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import * as https from 'https';

/**
 * Servicio que encapsula la lógica del SDK oficial de EnZona.
 * Usa Consumer Key + Consumer Secret con grant_type=client_credentials para
 * obtener un token de acceso y autenticar las llamadas a la API REST de EnZona.
 *
 * Endpoints EnZona (WSO2):
 *   Producción: https://api.enzona.net
 *   Sandbox:    https://apisandbox.enzona.net
 * Token: POST /token  (grant_type=client_credentials)
 * Pagos: POST ENZONA_PAYMENT_PATH (default: /payment/v1.0.0/payments)
 */
@Injectable()
export class EnzonaService {
  private readonly logger = new Logger(EnzonaService.name);
  private readonly baseUrl: string;
  private readonly paymentPath: string;
  private readonly qrMerchantPath: string;
  private readonly qrStatusPath: string;
  private readonly staticQrPath: string;
  private readonly consumerKey: string;
  private readonly consumerSecret: string;
  private readonly merchantUuid: string;
  private readonly http: AxiosInstance;

  private accessToken: string | null = null;
  private tokenExpiresAt = 0;
  private tokenIssuedAt = 0;
  private tokenPromise: Promise<string> | null = null;
  private static readonly MAX_RETRIES = 2;
  private static readonly RETRY_DELAY_MS = 1000;

  constructor() {
    const envBaseUrl = process.env.ENZONA_BASE_URL;
    if (envBaseUrl) {
      this.baseUrl = envBaseUrl.replace(/\/+$/, '');
    } else {
      this.baseUrl = 'https://api.enzona.net';
    }

    this.paymentPath = (process.env.ENZONA_PAYMENT_PATH ?? '').trim() || '/payment/v1.0.0/payments';
    this.qrMerchantPath = (process.env.ENZONA_QR_PATH ?? '').trim() || '/qr/v1.0.0/qr/merchant';
    this.qrStatusPath = (process.env.ENZONA_QR_STATUS_PATH ?? '').trim() || '/qr/v1.0.0/qr';
    // El recurso vive dentro de la Payment API: {ENZONA_PAYMENT_PATH}/vendor/code.
    this.staticQrPath =
      process.env.ENZONA_STATIC_QR_PATH?.trim() || `${this.paymentPath}/vendor/code`;
    
    // New: Consumer Key + Consumer Secret for client_credentials flow
    this.consumerKey = (process.env.CONSUMER_KEY ?? process.env.ENZONA_API_KEY ?? '').trim();
    this.consumerSecret = (process.env.CONSUMER_SECRET ?? process.env.ENZONA_SECRET ?? '').trim();
    
    // Keep backward compatibility: Username/Password still available for grant_type=password
    const legacyUsername = (process.env.ENZONA_USERNAME ?? '').trim();
    const legacyPassword = (process.env.ENZONA_PASSWORD ?? '').trim();
    
    this.merchantUuid = (process.env.ENZONA_MERCHANT_UUID ?? '').trim();

    if (!this.consumerKey || !this.consumerSecret) {
      this.logger.error('CONSUMER_KEY o CONSUMER_SECRET (o ENZONA_API_KEY/ENZONA_SECRET) no configuradas');
      if (!legacyUsername || !legacyPassword) {
        this.logger.error('ENZONA_USERNAME o ENZONA_PASSWORD no configuradas - se requiere una forma de autenticación');
      }
    }

    const rejectUnauthorized = process.env.ENZONA_REJECT_UNAUTHORIZED !== 'false';
    this.http = axios.create({
      // EnZona se alcanza por conexión directa; axios tomaría HTTP(S)_PROXY del
      // entorno y enrutaría las llamadas por un proxy que no llega a EnZona.
      proxy: false,
      httpsAgent: new https.Agent({ rejectUnauthorized }),
      timeout: 30000,
      maxRedirects: 0,
    });
    if (!rejectUnauthorized) {
      this.logger.warn('ENZONA_REJECT_UNAUTHORIZED=false — verificación SSL deshabilitada solo para EnZona');
    }

    this.logger.log(`EnZona config: baseUrl=${this.baseUrl}, paymentPath=${this.paymentPath}`);
    if (this.consumerKey && this.consumerSecret) {
      this.logger.log('Usando Consumer Key + Consumer Secret (grant_type=client_credentials)');
    } else if (legacyUsername && legacyPassword) {
      this.logger.log('Usando Username + Password (grant_type=password) - DEPRECADO');
    }
  }

  /**
   * Single-flight para obtener token: si ya hay una solicitud en vuelo,
   * retorna la misma Promise para evitar thundering herd.
   *
   * `forceRefresh` descarta el token cacheado: se usa cuando EnZona responde
   * 401 «Invalid Credentials» con un token que aún considerábamos vigente.
   */
  private async obtenerAccessToken(forceRefresh = false): Promise<string> {
    if (forceRefresh) {
      this.descartarToken();
    }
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

  private descartarToken(): void {
    if (this.accessToken) {
      this.logger.warn('Token EnZona descartado de la caché local');
    }
    this.accessToken = null;
    this.tokenExpiresAt = 0;
    this.tokenIssuedAt = 0;
  }

  private huellaToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex').slice(0, 8);
  }

  /**
   * Ejecuta una llamada a un recurso de EnZona con el token en caché.
   *
   * EnZona responde 401 «Invalid Credentials» (fault 900901) de forma
   * intermitente: se ha comprobado que el mismo token recién emitido devuelve
   * 200 y 401 en llamadas consecutivas, y también que la pasarela puede
   * devolver un token que sus recursos rechazan. Sin este reintento la
   * aplicación conservaba el token inválido hasta su expiración y todas las
   * llamadas fallaban durante casi una hora. Aquí se descarta el token, se
   * revoca en EnZona (POST /revoke: si no, /token devuelve el mismo token
   * cacheado aunque esté inválido) y se reintenta una sola vez.
   */
  private async conTokenEnzona<T>(fn: (token: string) => Promise<T>): Promise<T> {
    const token = await this.obtenerAccessToken();
    try {
      return await fn(token);
    } catch (error) {
      const status = error?.response?.status;
      const faultCode = error?.response?.data?.fault?.code;
      if (status !== 401 && faultCode !== 900901) throw error;

      this.logger.warn(
        `EnZona rechazó el token (status: ${status}, fault: ${faultCode ?? 'n/d'}) — ` +
          `token ${this.huellaToken(token)} emitido hace ${this.edadTokenSegundos()}s; ` +
          'se revoca, se descarta y se reintenta una vez',
      );
      this.descartarToken();
      await this.revocarToken(token);
      const nuevoToken = await this.obtenerAccessToken();
      if (nuevoToken === token) {
        this.logger.warn(
          `EnZona devolvió el mismo token (${this.huellaToken(token)}): se reintenta igualmente`,
        );
      }
      return await fn(nuevoToken);
    }
  }

  /**
   * Revoca el token en EnZona (POST /revoke) para que /token emita uno nuevo.
   * EnZona cachea la respuesta de /token por cliente: descartar solo el token
   * local devuelve el mismo UUID inválido. Mejor esfuerzo: si la revocación
   * falla no se interrumpe el reintento.
   */
  private async revocarToken(token: string): Promise<void> {
    if (!this.consumerKey || !this.consumerSecret) return;
    try {
      const credentials = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString('base64');
      await this.http.post(
        `${this.baseUrl}/revoke`,
        new URLSearchParams({ token, token_type_hint: 'access_token' }).toString(),
        {
          headers: {
            Authorization: `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        },
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo revocar el token EnZona (${this.huellaToken(token)}): ${error?.message ?? error}`,
      );
    }
  }

  private edadTokenSegundos(): number {
    if (!this.tokenIssuedAt) return 0;
    return Math.round((Date.now() - this.tokenIssuedAt) / 1000);
  }

  private async refrescarToken(): Promise<string> {
    try {
      const credentials = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString('base64');
      const scope = 'enzona_business_payment enzona_business_qr';

      // Determine auth flow: use new CONSUMER_KEY/CONSUMER_SECRET first, fallback to legacy USERNAME/PASSWORD
      const legacyUsername = (process.env.ENZONA_USERNAME ?? '').trim();
      const legacyPassword = (process.env.ENZONA_PASSWORD ?? '').trim();
      const hasNewCredentials = this.consumerKey && this.consumerSecret;
      const hasLegacyCredentials = legacyUsername && legacyPassword;

      let body: string;
      if (hasNewCredentials) {
        // New flow: grant_type=client_credentials with Consumer Key + Consumer Secret
        body = new URLSearchParams({
          grant_type: 'client_credentials',
          scope,
        }).toString();
        this.logger.log('Solicitando token con grant_type=client_credentials');
      } else if (hasLegacyCredentials) {
        // Legacy flow: grant_type=password with Username + Password
        body = new URLSearchParams({
          grant_type: 'password',
          username: legacyUsername,
          password: legacyPassword,
          scope,
        }).toString();
        this.logger.warn('Usando grant_type=password (ENZONA_USERNAME/ENZONA_PASSWORD) - modo legado');
      } else {
        throw new Error('No hay credenciales válidas: define CONSUMER_KEY/CONSUMER_SECRET o ENZONA_USERNAME/ENZONA_PASSWORD');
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
      this.tokenIssuedAt = Date.now();
      this.tokenExpiresAt = this.tokenIssuedAt + (expiresIn - 60) * 1000;

      this.logger.log(
        `Token de acceso EnZona obtenido correctamente (${this.huellaToken(this.accessToken!)}, ${expiresIn}s)`,
      );
      return this.accessToken!;
    } catch (error) {
      this.descartarToken();
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(`Error al obtener token EnZona — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}, baseUrl: ${this.baseUrl}`);
      throw new InternalServerErrorException('Fallo al autenticar con EnZona');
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

  /**
   * Ejecuta una petición HTTP con reintento automático para errores transitorios (502, 503, 504, ECONNRESET, etc.).
   */
  private async conReintento<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: any;
    for (let attempt = 0; attempt <= EnzonaService.MAX_RETRIES; attempt++) {
      try {
        return await fn();
      } catch (err: any) {
        lastError = err;
        if (attempt < EnzonaService.MAX_RETRIES && EnzonaService.isRetryableError(err)) {
          this.logger.warn(`Reintento ${attempt + 1}/${EnzonaService.MAX_RETRIES} para petición EnZona: ${err.message ?? err.code}`);
          await EnzonaService.delay(EnzonaService.RETRY_DELAY_MS * (attempt + 1));
        } else {
          throw err;
        }
      }
    }
    throw lastError;
  }

  async crearPago(payload: any): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.paymentPath}`;
        this.logger.log(`Creando pago EnZona en: ${url}`);
        this.logger.debug(`Payload enviado a EnZona: ${JSON.stringify(payload)}`);

        const response = await this.conTokenEnzona((token) =>
          this.http.post(url, payload, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
          }),
        );

        // EnZona puede devolver HTML vacío en vez de JSON (redirect/error del gateway)
        if (typeof response.data === 'string' || !response.data?.transaction_uuid) {
          this.logger.error(`EnZona respondió sin JSON válido: ${typeof response.data === 'string' ? response.data.substring(0, 200) : JSON.stringify(response.data).substring(0, 200)}`);
          throw new InternalServerErrorException('EnZona no devolvió una respuesta válida de pago');
        }

        this.logger.log(`Pago EnZona creado exitosamente: ${JSON.stringify(response.data)}`);
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(`Error al crear pago EnZona — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}, payload: ${JSON.stringify(payload)}`);
      throw new InternalServerErrorException('Fallo al crear el pago con EnZona');
    }
  }

  /**
   * Crea un código QR de pago para comercio usando la QRAPI de EnZona.
   * Endpoint: POST /qr/v1.0.0/qr/merchant
   * Payload: { amount, currency, description, return_url, notify_url, terminal_id, permanent }
   * Retorna: { qr_code, qr_image_url, ... }
   */
  async crearPagoQR(payload: any): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.qrMerchantPath}`;
        this.logger.log(`Creando pago QR EnZona en: ${url}`);
        this.logger.debug(`Payload QR enviado a EnZona: ${JSON.stringify(payload)}`);

        const response = await this.conTokenEnzona((token) =>
          this.http.post(url, payload, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
          }),
        );

        if (typeof response.data === 'string' || !response.data) {
          this.logger.error(`EnZona QR respondió sin JSON válido: ${typeof response.data === 'string' ? response.data.substring(0, 200) : JSON.stringify(response.data).substring(0, 200)}`);
          throw new InternalServerErrorException('EnZona no devolvió una respuesta válida de QR');
        }

        this.logger.log(`Pago QR EnZona creado exitosamente: ${JSON.stringify(response.data)}`);
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      const fault = body?.fault;
      const detalle = (
        fault
          ? `HTTP ${status ?? 'n/d'} (fault ${fault.code ?? 'n/d'}: ${fault.description ?? fault.message ?? 'sin descripción'})`
          : status
            ? `HTTP ${status}`
            : msg || code || 'error desconocido'
      ).slice(0, 200);
      this.logger.error(`Error al crear pago QR EnZona — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}, payload: ${JSON.stringify(payload)}`);
      throw new InternalServerErrorException(`Fallo al crear el pago QR con EnZona: ${detalle}`);
    }
  }

  /**
   * Obtiene el código QR estático del comercio (Payment API, sin QRAPI).
   *
   * Endpoint: `GET {ENZONA_PAYMENT_PATH}/vendor/code` (por defecto
   * `/payment/v1.0.0/payments/vendor/code`; `ENZONA_STATIC_QR_PATH` lo
   * sobreescribe si EnZona publica el recurso en otra ruta).
   * La guía de EnZona documenta este recurso como GET con los parámetros en el
   * cuerpo: funding_source_uuid, amount, vendor_identity_code, description,
   * currency y payment_password. `amount` se omite cuando no se envía para que
   * el QR admita monto libre; si la pasarela exige un monto, se puede cambiar
   * el verbo con `ENZONA_STATIC_QR_METHOD=POST`.
   *
   * La respuesta se normaliza a `{ qrCodeData, qrImageUrl, vendorIdentityCode }`
   * además de los campos originales, porque EnZona ha usado nombres distintos
   * (`qr_code`, `qr_code_data`, `qr_image_url`) en sus recursos.
   */
  async obtenerQRComercio(params?: {
    fundingSourceUuid?: string;
    amount?: number | string;
    vendorIdentityCode?: string;
    description?: string;
    currency?: string;
    paymentPassword?: string;
  }): Promise<any> {
    const fundingSourceUuid =
      (params?.fundingSourceUuid ?? process.env.ENZONA_FUNDING_SOURCE_UUID ?? '').trim();
    if (!fundingSourceUuid) {
      const mensaje =
        'ENZONA_FUNDING_SOURCE_UUID no configurada: es la cuenta del comercio asociada al QR estático';
      this.logger.error(mensaje);
      throw new ServiceUnavailableException(mensaje);
    }

    const vendorIdentityCode =
      (params?.vendorIdentityCode ?? process.env.ENZONA_STATIC_QR_VENDOR_ID ?? '').trim();
    const paymentPassword =
      (params?.paymentPassword ?? process.env.ENZONA_STATIC_QR_PASSWORD ?? '').trim();
    const amount = params?.amount != null ? Number(params.amount) : NaN;

    const payload: Record<string, string> = {
      funding_source_uuid: fundingSourceUuid,
      description: params?.description ?? 'Venta por QR estático',
      currency: (params?.currency ?? 'CUP').toUpperCase(),
    };
    if (Number.isFinite(amount) && amount > 0) payload.amount = amount.toFixed(2);
    if (vendorIdentityCode) payload.vendor_identity_code = vendorIdentityCode;
    if (paymentPassword) payload.payment_password = paymentPassword;

    const metodo = (process.env.ENZONA_STATIC_QR_METHOD ?? 'GET').toUpperCase();

    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.staticQrPath}`;
        this.logger.log(`Obteniendo QR estático de EnZona (${metodo}) en: ${url}`);

        const response = await this.conTokenEnzona((token) => {
          const headers = {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
          };
          return metodo === 'POST'
            ? this.http.post(url, payload, { headers })
            : this.http.get(url, { headers, params: payload });
        });

        if (typeof response.data === 'string' || !response.data) {
          this.logger.error(
            `EnZona QR estático respondió sin JSON válido: ${typeof response.data === 'string' ? response.data.substring(0, 200) : JSON.stringify(response.data)}`,
          );
          throw new InternalServerErrorException('EnZona no devolvió una respuesta válida del QR estático');
        }

        const data = response.data as Record<string, unknown>;
        const qrCodeData =
          data.qr_code_data ?? data.qr_code ?? data.vendor_identity_code ?? vendorIdentityCode ?? null;
        const qrImageUrl = data.qr_image_url ?? data.qr_image ?? null;
        const vendorCode = data.vendor_identity_code ?? vendorIdentityCode ?? null;

        this.logger.log(
          `QR estático EnZona obtenido: vendor_identity_code=${vendorCode ?? 'ausente'}, imagen=${qrImageUrl ? 'presente' : 'ausente'}, codigo=${qrCodeData ? 'presente' : 'ausente'}`,
        );
        return { ...data, qrCodeData, qrImageUrl, vendorIdentityCode: vendorCode };
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(
        `Error al obtener QR estático EnZona — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}, payload: ${JSON.stringify(payload)}`,
      );
      throw new InternalServerErrorException(
        `Fallo al obtener el QR estático del comercio con EnZona${status ? ` (HTTP ${status})` : ''}`,
      );
    }
  }

  /**
   * Lista los pagos del comercio (GET /payment/v1.0.0/payments).
   *
   * La Payment API sí incluye los pagos hechos por QR (transaction_code 1504),
   * aunque el `qr_code` de la QRAPI no sirva como identificador en este recurso.
   * Se usa para reconciliar el `transaction_uuid` real de un pago QR: la QRAPI
   * no lo devuelve al crear el código y, una vez usado, GET /qr/{qr_code}
   * responde 4078 ("El código QR ya fue utilizado").
   */
  async listarPagos(params?: {
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
    statusFilter?: string;
  }): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.paymentPath}`;
        const response = await this.conTokenEnzona((token) =>
          this.http.get(url, {
            headers: {
              Authorization: `Bearer ${token}`,
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
            params: {
              merchant_uuid: this.merchantUuid,
              limit: params?.limit ?? 100,
              offset: params?.offset ?? 0,
              order_filter: 'desc',
              ...(params?.startDate ? { start_date_filter: params.startDate } : {}),
              ...(params?.endDate ? { end_date_filter: params.endDate } : {}),
              ...(params?.statusFilter ? { status_filter: params.statusFilter } : {}),
            },
          }),
        );

        if (typeof response.data === 'string' || !response.data) {
          this.logger.error(`EnZona respondió sin JSON válido al listar pagos: ${typeof response.data === 'string' ? response.data.substring(0, 200) : 'vacío'}`);
          throw new InternalServerErrorException('EnZona no devolvió una lista de pagos válida');
        }

        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      this.logger.error(`Error al listar pagos EnZona — status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al listar los pagos de EnZona');
    }
  }

  /**
   * Consulta el estado real del pago (GET /payments/{id}).
   * Alias de obtenerEstadoPago — se usa para verificar status_code === 1116
   * (confirmado) antes de llamar a completarPago().
   */
  async consultarEstadoPago(transactionId: string): Promise<any> {
    return this.obtenerEstadoPago(transactionId);
  }

  async obtenerEstadoPago(paymentId: string): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const response = await this.conTokenEnzona((token) =>
          this.http.get(`${this.baseUrl}${this.paymentPath}/${paymentId}`, {
            headers: {
              Authorization: `Bearer ${token}`,
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
          }),
        );
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      this.logger.error(`Error al consultar pago EnZona — status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al consultar el pago con EnZona');
    }
  }

  /**
   * Consulta el estado de un QR de pago (GET /qr/v1.0.0/qr/{qr_code}).
   *
   * Los pagos por QR NO existen en el recurso de pagos (`paymentPath`): el código
   * QR de la QRAPI solo puede consultarse en el recurso de QR. Consultar
   * `payments/{qrCode}` devuelve error y el pago queda pendiente para siempre.
   */
  async consultarEstadoQR(qrCode: string): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.qrStatusPath}/${encodeURIComponent(qrCode)}`;
        this.logger.log(`Consultando estado QR EnZona en: ${url}`);

        const response = await this.conTokenEnzona((token) =>
          this.http.get(url, {
            headers: {
              Authorization: `Bearer ${token}`,
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
          }),
        );

        if (typeof response.data === 'string') {
          this.logger.error(`EnZona QR respondió HTML en vez de JSON: ${response.data.substring(0, 200)}`);
          throw new InternalServerErrorException('EnZona no devolvió una respuesta válida de QR');
        }

        this.logger.log(`Estado QR EnZona: ${JSON.stringify(response.data)}`);
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      this.logger.error(`Error al consultar estado QR EnZona — qrCode: ${qrCode}, status: ${status}, body: ${JSON.stringify(body)}`);
      throw new InternalServerErrorException('Fallo al consultar el estado del pago QR con EnZona');
    }
  }

  /**
   * Completa un pago en EnZona.
   * Endpoint: POST /payment/v1.0.0/payments/{transactionId}/complete
   *
   * IMPORTANTE: NO se usa PUT /confirm/{id}. El flujo correcto para web es:
   * 1. POST /payments → crear pago
   * 2. Redirigir a web de EnZona → cliente paga
   * 3. GET /payments/{id} → verificar status_code === 1116 (confirmado)
   * 4. POST /payments/{id}/complete → completar el pago
   *
   * Este método implementa el paso 4. El PUT /confirm/{id} NO es el endpoint
   * correcto según la documentación de EnZona.
   */
  async completarPago(transactionId: string): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.paymentPath}/${transactionId}/complete`;
        this.logger.log(`Completando pago EnZona en: ${url}`);

        const response = await this.conTokenEnzona((token) =>
          this.http.post(url, {}, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
            maxRedirects: 0,
          }),
        );

        this.logger.log(`Pago EnZona completado exitosamente: ${JSON.stringify(response.data)}`);
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(
        `Error al completar pago EnZona — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}`,
      );
      throw new InternalServerErrorException('Fallo al completar el pago con EnZona');
    }
  }

  /**
   * Solicita la devolución total (o parcial) de un pago.
   * Endpoint: POST /payment/v1.0.0/payments/{transaction_uuid}/refund
   *
   * `transactionId` debe ser el identificador que devolvió EnZona al crear el
   * pago (transaction_uuid), NO el id local de la base de datos: la API de
   * EnZona no conoce los ids internos del e-commerce.
   *
   * Devolución total: body `{}`.
   * Devolución parcial: `{ amount: { total: '10.00' }, description: '...' }`.
   */
  async refund(
    transactionId: string,
    options?: { amount?: number | string; description?: string },
  ): Promise<any> {
    try {
      return await this.conReintento(async () => {
        const url = `${this.baseUrl}${this.paymentPath}/${encodeURIComponent(transactionId)}/refund`;
        const body = options?.amount != null
          ? { amount: { total: String(options.amount) }, description: options.description ?? '' }
          : {};
        this.logger.log(`Solicitando reembolso EnZona en: ${url}`);

        const response = await this.conTokenEnzona((token) =>
          this.http.post(url, body, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              ...(process.env.ENZONA_SEND_MERCHANT_UUID === 'true' ? { 'X-Merchant-UUID': this.merchantUuid } : {}),
            },
          }),
        );

        if (typeof response.data === 'string' || !response.data) {
          this.logger.error(
            `EnZona refund respondió sin JSON válido: ${typeof response.data === 'string' ? response.data.substring(0, 200) : JSON.stringify(response.data)}`,
          );
          throw new InternalServerErrorException('EnZona no devolvió una respuesta válida del reembolso');
        }

        this.logger.log(`Reembolso EnZona aceptado: ${JSON.stringify(response.data)}`);
        return response.data;
      });
    } catch (error) {
      const status = error.response?.status;
      const body = error.response?.data;
      const code = error.code ?? error.cause?.code;
      const msg = error.message ?? error.cause?.message;
      this.logger.error(
        `Error al reembolsar pago EnZona — code: ${code}, message: ${msg}, status: ${status}, body: ${JSON.stringify(body)}, transactionId: ${transactionId}`,
      );
      throw new InternalServerErrorException('Fallo al solicitar el reembolso a EnZona');
    }
  }

  validarFirma(rawBody: string, signature: string): boolean {
    const hmac = crypto.createHmac('sha256', this.consumerSecret);
    hmac.update(rawBody);
    const digest = hmac.digest('hex');
    try {
      // timingSafeEqual lanza si los buffers tienen longitudes diferentes.
      // Algunos gateways envían la firma con prefijo "sha256=" u otro formato.
      const sig = signature.replace(/^sha256=/i, '').replace(/^sha512=/i, '');
      const digestBuf = Buffer.from(digest);
      const sigBuf = Buffer.from(sig);
      if (digestBuf.length !== sigBuf.length) {
        this.logger.warn(`Firma HMAC con longitud diferente: digest=${digestBuf.length}, signature=${sigBuf.length}`);
        return false;
      }
      const valida = crypto.timingSafeEqual(digestBuf, sigBuf);
      if (!valida) {
        this.logger.warn('Firma HMAC de webhook EnZona no válida');
      }
      return valida;
    } catch {
      this.logger.warn('Firma HMAC de webhook EnZona con formato inválido');
      return false;
    }
  }
}
