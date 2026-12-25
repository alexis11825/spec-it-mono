import { Test } from '@nestjs/testing';
import { InternalServerErrorException } from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { TransfermovilService } from './transfermovil.service';

jest.mock('axios');
jest.mock('crypto');

describe('TransfermovilService', () => {
  let service: TransfermovilService;
  let mockAxiosInstance: { post: jest.Mock; get: jest.Mock };

  beforeEach(async () => {
    process.env.TRANSFERMOVIL_API_KEY = 'test_key';
    process.env.TRANSFERMOVIL_SECRET = 'test_secret';
    process.env.TRANSFERMOVIL_USERNAME = 'test_user';
    process.env.TRANSFERMOVIL_PASSWORD = 'test_pass';
    process.env.TRANSFERMOVIL_MERCHANT_UUID = 'merchant-123';
    process.env.TRANSFERMOVIL_BASE_URL = 'https://api.test.com';

    mockAxiosInstance = {
      post: jest.fn(),
      get: jest.fn(),
    };
    (axios.create as jest.Mock).mockReturnValue(mockAxiosInstance);

    const moduleRef = await Test.createTestingModule({
      providers: [TransfermovilService],
    }).compile();

    service = moduleRef.get<TransfermovilService>(TransfermovilService);

    // Mock crypto para la validación de firma (digest hex de 64 caracteres)
    (crypto.createHmac as jest.Mock).mockReturnValue({
      update: jest.fn().mockReturnThis(),
      digest: jest.fn().mockReturnValue('a'.repeat(64)),
    });
    (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);
  });

  afterEach(() => {
    jest.clearAllMocks();
    delete process.env.TRANSFERMOVIL_API_KEY;
    delete process.env.TRANSFERMOVIL_SECRET;
    delete process.env.TRANSFERMOVIL_USERNAME;
    delete process.env.TRANSFERMOVIL_PASSWORD;
    delete process.env.TRANSFERMOVIL_MERCHANT_UUID;
    delete process.env.TRANSFERMOVIL_BASE_URL;
  });

  it('debería estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('crearPago', () => {
    it('debería obtener token y crear un pago exitosamente', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } }) // Token
        .mockResolvedValueOnce({ data: { transaction_uuid: 'tx-123', status_denom: 'CREADO' } }); // Pago

      const result = await service.crearPago({ amount: 100 });
      
      expect(result.transaction_uuid).toBe('tx-123');
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
      expect(mockAxiosInstance.post).toHaveBeenLastCalledWith(
        'https://api.test.com/transfermovil/v1.0.0/payments',
        { amount: 100 },
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer token123',
            'X-Merchant-UUID': 'merchant-123',
          }),
        }),
      );
    });

    it('debería lanzar InternalServerErrorException si la respuesta no contiene transaction_uuid', async () => {
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } }) // Token
        .mockResolvedValueOnce({ data: { error: 'algo falló' } }); // Pago inválido

      await expect(service.crearPago({ amount: 100 })).rejects.toThrow(InternalServerErrorException);
    });

    it('debería reintentar en errores 503 y luego tener éxito', async () => {
      const error503 = { response: { status: 503 } };
      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } }) // Token inicial
        .mockRejectedValueOnce(error503) // Intento 1 falla
        .mockResolvedValueOnce({ data: { transaction_uuid: 'tx-123', status_denom: 'CREADO' } }); // Intento 2 OK

      const result = await service.crearPago({ amount: 100 });
      expect(result.transaction_uuid).toBe('tx-123');
    });
  });

  describe('obtenerEstadoPago', () => {
    it('debería obtener el estado del pago correctamente', async () => {
      mockAxiosInstance.post.mockResolvedValueOnce({ data: { access_token: 'token123', expires_in: 3600 } }); // Token
      mockAxiosInstance.get.mockResolvedValueOnce({ data: { status: 'COMPLETED' } });

      const result = await service.obtenerEstadoPago('merchant_op_1');
      expect(result.status).toBe('COMPLETED');
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        'https://api.test.com/transfermovil/v1.0.0/payments/merchant_op_1',
        expect.objectContaining({
          headers: { Authorization: 'Bearer token123' },
        }),
      );
    });
  });

  describe('validarFirma', () => {
    it('debería retornar true si la firma es válida', () => {
      const isValid = service.validarFirma('raw_body', `sha256=${'a'.repeat(64)}`);
      expect(isValid).toBe(true);
      expect(crypto.timingSafeEqual).toHaveBeenCalled();
    });

    it('debería retornar false si la firma es inválida', () => {
      (crypto.timingSafeEqual as jest.Mock).mockReturnValueOnce(false);
      const isValid = service.validarFirma('raw_body', `sha256=${'b'.repeat(64)}`);
      expect(isValid).toBe(false);
    });
  });
});