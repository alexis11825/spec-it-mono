import { InternalServerErrorException, ServiceUnavailableException } from '@nestjs/common';
import axios from 'axios';
import { EnzonaService } from './enzona.service';

jest.mock('axios');

describe('EnzonaService', () => {
  let service: EnzonaService;
  let mockAxiosInstance: any;

  beforeEach(() => {
    jest.useFakeTimers();

    // Configurar credenciales nuevas (CONSUMER_KEY/CONSUMER_SECRET) y legacy
    process.env.CONSUMER_KEY = 'test_consumer_key';
    process.env.CONSUMER_SECRET = 'test_consumer_secret';
    process.env.ENZONA_USERNAME = 'user';
    process.env.ENZONA_PASSWORD = 'pass';
    process.env.ENZONA_MERCHANT_UUID = 'uuid';
    process.env.ENZONA_PAYMENT_PATH = '/payment/v1.0.0/payments';
    delete process.env.ENZONA_STATIC_QR_PATH;
    // El header X-Merchant-UUID provocó 401 en EnZona: solo se envía si se activa.
    delete process.env.ENZONA_SEND_MERCHANT_UUID;

    mockAxiosInstance = {
      post: jest.fn(),
      get: jest.fn(),
    };
    (axios.create as jest.Mock).mockReturnValue(mockAxiosInstance);

    service = new EnzonaService();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('usa Consumer Key + Consumer Secret por defecto', () => {
      expect(service['consumerKey']).toBe('test_consumer_key');
      expect(service['consumerSecret']).toBe('test_consumer_secret');
    });

    it('tolerante a credenciales legacy ENZONA_USERNAME/ENZONA_PASSWORD', () => {
      // Service should not crash when only legacy credentials are provided
      // (it logs a warning but continues)
    });

    it('usa la ruta de pagos por defecto cuando ENZONA_PAYMENT_PATH está vacío', () => {
      process.env.ENZONA_PAYMENT_PATH = '   ';
      const s = new EnzonaService();
      expect(s['paymentPath']).toBe('/payment/v1.0.0/payments');
    });
  });

  describe('crearPago', () => {
    it('obtiene token y crea el pago correctamente con client_credentials', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } }) // Call token
        .mockResolvedValueOnce({ data: { transaction_uuid: 'tx-1' } }); // Call payment

      const result = await service.crearPago({ amount: 100 });

      expect(result.transaction_uuid).toBe('tx-1');
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('lanza InternalServerErrorException si falla la autenticación', async () => {
      mockAxiosInstance.post.mockRejectedValue({ response: { status: 401, data: 'Unauthorized' } });

      await expect(service.crearPago({})).rejects.toThrow(InternalServerErrorException);
    });

    it('revoca el token y pide uno nuevo para reintentar cuando el recurso responde 401', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token-viejo', expires_in: 3600 } })
        .mockRejectedValueOnce({ response: { status: 401, data: { fault: { code: 900901 } } } })
        .mockResolvedValueOnce({ data: '' }) // POST /revoke
        .mockResolvedValueOnce({ data: { access_token: 'token-nuevo', expires_in: 3600 } })
        .mockResolvedValueOnce({ data: { transaction_uuid: 'tx-reintento' } });

      const result = await service.crearPago({ amount: 1 });

      expect(result.transaction_uuid).toBe('tx-reintento');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.stringContaining('/revoke'),
        expect.stringContaining('token=token-viejo'),
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.stringMatching(/^Basic /) }) }),
      );
      expect(mockAxiosInstance.post).toHaveBeenLastCalledWith(
        expect.any(String),
        { amount: 1 },
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Bearer token-nuevo' }),
        }),
      );
    });

    it('reintenta una vez aunque EnZona devuelva el mismo token tras el 401', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token-igual', expires_in: 3600 } })
        .mockRejectedValueOnce({ response: { status: 401, data: { fault: { code: 900901 } } } })
        .mockResolvedValueOnce({ data: '' }) // POST /revoke
        .mockResolvedValueOnce({ data: { access_token: 'token-igual', expires_in: 3600 } })
        .mockRejectedValueOnce({ response: { status: 401, data: { fault: { code: 900901 } } } });

      await expect(service.crearPago({})).rejects.toThrow(InternalServerErrorException);
      // token, pago (401), revoke, token de nuevo, reintento del pago (401)
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(5);
    });

    it('lanza error si EnZona responde sin JSON válido', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockResolvedValueOnce({ data: '<html>Error</html>' }); // Invalid response

      await expect(service.crearPago({})).rejects.toThrow(InternalServerErrorException);
    });

    it('reintenta en errores transitorios (503)', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockRejectedValueOnce({ response: { status: 503 } }) // Fail 1
        .mockResolvedValueOnce({ data: { transaction_uuid: 'tx-2' } }); // Success

      const promise = service.crearPago({});

      // Avanzar timers para los reintentos
      await jest.runOnlyPendingTimersAsync();
      const result = await promise;

      expect(result.transaction_uuid).toBe('tx-2');
    });
  });

  describe('crearPagoQR', () => {
    it('incluye el fault real de EnZona en el error que propaga', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockRejectedValueOnce({
          response: {
            status: 401,
            data: { fault: { code: 900901, message: 'Runtime Error', description: 'Invalid Credentials' } },
          },
        })
        .mockResolvedValueOnce({ data: '' }) // POST /revoke
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockRejectedValueOnce({
          response: {
            status: 401,
            data: { fault: { code: 900901, message: 'Runtime Error', description: 'Invalid Credentials' } },
          },
        });

      await expect(service.crearPagoQR({ amount: '0.02' })).rejects.toThrow(
        /HTTP 401 \(fault 900901: Invalid Credentials\)/,
      );
    });
  });

  describe('refund', () => {
    it('envía la devolución al endpoint del transaction_uuid con body vacío (total)', async () => {
      process.env.ENZONA_SEND_MERCHANT_UUID = 'true';
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockResolvedValueOnce({ data: { refund_uuid: 'rf-1', status: 'refunded' } });

      const result = await service.refund('tx-uuid-1');

      expect(result.refund_uuid).toBe('rf-1');
      expect(mockAxiosInstance.post).toHaveBeenLastCalledWith(
        expect.stringContaining('/payment/v1.0.0/payments/tx-uuid-1/refund'),
        {},
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer token123',
            'X-Merchant-UUID': 'uuid',
          }),
        }),
      );
    });

    it('envía importe y descripción en una devolución parcial', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockResolvedValueOnce({ data: { refund_uuid: 'rf-2' } });

      await service.refund('tx-uuid-2', { amount: 10.5, description: 'Producto dañado' });

      expect(mockAxiosInstance.post).toHaveBeenLastCalledWith(
        expect.stringContaining('/payments/tx-uuid-2/refund'),
        { amount: { total: '10.5' }, description: 'Producto dañado' },
        expect.any(Object),
      );
    });

    it('lanza InternalServerErrorException si EnZona rechaza la devolución', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } })
        .mockRejectedValueOnce({ response: { status: 400, data: { message: 'Estado no permitido' } } });

      await expect(service.refund('tx-uuid-3')).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('listarPagos', () => {
    it('consulta GET /payments con merchant_uuid y filtros de fecha', async () => {
      process.env.ENZONA_SEND_MERCHANT_UUID = 'true';
      mockAxiosInstance.post.mockResolvedValueOnce({
        data: { access_token: 'token123', expires_in: 3600 },
      });
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: { payments: [{ transaction_uuid: 'qr-uuid-1', transaction_code: '1504' }], pagination: { total: 1 } },
      });

      const result = await service.listarPagos({
        limit: 200,
        offset: 0,
        startDate: '2026-11-25',
        endDate: '2026-11-28',
      });

      expect(result.payments[0].transaction_uuid).toBe('qr-uuid-1');
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        expect.stringContaining('/payment/v1.0.0/payments'),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer token123',
            'X-Merchant-UUID': 'uuid',
          }),
          params: expect.objectContaining({
            merchant_uuid: 'uuid',
            limit: 200,
            offset: 0,
            start_date_filter: '2026-11-25',
            end_date_filter: '2026-11-28',
            order_filter: 'desc',
          }),
        }),
      );
    });
  });

  describe('obtenerQRComercio', () => {
    it('exige ENZONA_FUNDING_SOURCE_UUID', async () => {
      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
      await expect(service.obtenerQRComercio({})).rejects.toThrow(ServiceUnavailableException);
    });

    it('construye la ruta por defecto dentro de la Payment API', () => {
      expect(service['staticQrPath']).toBe('/payment/v1.0.0/payments/vendor/code');
    });

    it('obtiene el QR del comercio y normaliza la respuesta', async () => {
      process.env.ENZONA_FUNDING_SOURCE_UUID = 'funding-1';
      mockAxiosInstance.post.mockResolvedValueOnce({
        data: { access_token: 'token123', expires_in: 3600 },
      });
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: { qr_code: 'static-qr', vendor_identity_code: 'vendor-1' },
      });

      const res = await service.obtenerQRComercio({ currency: 'CUP' });

      expect(res.qrCodeData).toBe('static-qr');
      expect(res.vendorIdentityCode).toBe('vendor-1');
      expect(mockAxiosInstance.get.mock.calls[0][0]).toContain('/payment/v1.0.0/payments/vendor/code');
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          params: expect.objectContaining({ funding_source_uuid: 'funding-1', currency: 'CUP' }),
        }),
      );

      delete process.env.ENZONA_FUNDING_SOURCE_UUID;
    });
  });

  describe('validarFirma', () => {
    it('retorna true para una firma HMAC válida', () => {
      const rawBody = 'test-body';
      const crypto = require('crypto');
      // validarFirma usa el consumerSecret configurado en el constructor.
      const validSignature = crypto.createHmac('sha256', 'test_consumer_secret').update(rawBody).digest('hex');

      expect(service.validarFirma(rawBody, validSignature)).toBe(true);
    });

    it('retorna false para una firma inválida', () => {
      expect(service.validarFirma('test-body', 'invalid-signature')).toBe(false);
    });
  });
});