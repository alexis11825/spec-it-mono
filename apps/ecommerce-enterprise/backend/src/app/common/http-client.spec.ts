import { HttpException } from '@nestjs/common';
import axios from 'axios';
import { HttpClient, HttpRequestOptions } from './http-client';

// ── Mocks ────────────────────────────────────────────────────────────

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// ── Tests ────────────────────────────────────────────────────────────

describe('HttpClient', () => {
  let client: HttpClient;

  beforeEach(() => {
    jest.clearAllMocks();
    client = new HttpClient();
  });

  it('debe estar definido', () => {
    expect(client).toBeDefined();
  });

  // ── request ──────────────────────────────────────────────────

  describe('request', () => {
    const defaultAxiosResponse = {
      status: 200,
      data: { result: 'ok' },
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    it('debe retornar response.data para respuesta exitosa', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      const result = await client.request('GET', 'http://localhost:3001/products');

      expect(result).toEqual({ result: 'ok' });
    });

    it('debe llamar axios.request con el método y URL correctos', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      await client.request('POST', 'http://localhost:3002/orders');

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          url: 'http://localhost:3002/orders',
        }),
      );
    });

    it('debe enviar body en la petición', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);
      const body = { name: 'test' };

      await client.request('POST', 'http://localhost/api', { body });

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({ data: body }),
      );
    });

    it('debe enviar headers personalizados', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);
      const headers = { Authorization: 'Bearer token' };

      await client.request('GET', 'http://localhost/api', { headers });

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({ headers }),
      );
    });

    it('debe enviar query params', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);
      const params = { page: '1', limit: '10' };

      await client.request('GET', 'http://localhost/api', { params });

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({ params }),
      );
    });

    it('debe desactivar proxy HTTP del entorno', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      await client.request('GET', 'http://localhost/api');

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({ proxy: false }),
      );
    });

    it('debe configurar timeout de 30 segundos', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      await client.request('GET', 'http://localhost/api');

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({ timeout: 30000 }),
      );
    });

    it('debe configurar validateStatus para no lanzar automáticamente', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      await client.request('GET', 'http://localhost/api');

      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({ validateStatus: expect.any(Function) }),
      );
      const call = mockedAxios.request.mock.calls[0][0];
      expect(call.validateStatus).toBeInstanceOf(Function);
    });

    it('debe lanzar HttpException para status 400', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        status: 400,
        data: { message: 'Bad request data' },
        statusText: 'Bad Request',
        headers: {},
        config: {} as any,
      });

      await expect(client.request('POST', 'http://localhost/api')).rejects.toThrow(HttpException);
    });

    it('debe lanzar HttpException con mensaje del servidor upstream', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        status: 400,
        data: { message: 'Bad request data' },
        statusText: 'Bad Request',
        headers: {},
        config: {} as any,
      });

      try {
        await client.request('POST', 'http://localhost/api');
        fail('Debería haber lanzado HttpException');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).message).toBe('Bad request data');
        expect((error as HttpException).getStatus()).toBe(400);
      }
    });

    it('debe lanzar HttpException con mensaje genérico si upstream no devuelve mensaje', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        status: 500,
        data: {},
        statusText: 'Internal Server Error',
        headers: {},
        config: {} as any,
      });

      try {
        await client.request('GET', 'http://localhost/api');
        fail('Debería haber lanzado HttpException');
      } catch (error) {
        expect((error as HttpException).message).toBe('Error del servicio upstream (500)');
        expect((error as HttpException).getStatus()).toBe(500);
      }
    });

    it('debe lanzar HttpException para status 404', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        status: 404,
        data: { message: 'Not found' },
        statusText: 'Not Found',
        headers: {},
        config: {} as any,
      });

      try {
        await client.request('GET', 'http://localhost/api/missing');
        fail('Debería haber lanzado HttpException');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(404);
      }
    });

    it('debe lanzar HttpException para status 401', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        status: 401,
        data: { message: 'Unauthorized' },
        statusText: 'Unauthorized',
        headers: {},
        config: {} as any,
      });

      await expect(client.request('GET', 'http://localhost/api')).rejects.toThrow(HttpException);
    });

    it('no debe lanzar error para status 200', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      await expect(client.request('GET', 'http://localhost/api')).resolves.toBeDefined();
    });

    it('no debe lanzar error para status 201', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        ...defaultAxiosResponse,
        status: 201,
        data: { id: 1 },
      });

      await expect(client.request('POST', 'http://localhost/api')).resolves.toBeDefined();
    });

    it('no debe lanzar error para status 204', async () => {
      mockedAxios.request.mockResolvedValueOnce({
        ...defaultAxiosResponse,
        status: 204,
        data: null,
      });

      const result = await client.request('DELETE', 'http://localhost/api/1');
      expect(result).toBeNull();
    });

    it('debe funcionar sin opciones', async () => {
      mockedAxios.request.mockResolvedValueOnce(defaultAxiosResponse);

      const result = await client.request('GET', 'http://localhost/api');

      expect(result).toEqual({ result: 'ok' });
      expect(mockedAxios.request).toHaveBeenCalledWith(
        expect.objectContaining({
          data: undefined,
          headers: undefined,
          params: undefined,
        }),
      );
    });

    it('debe propagar errores de red de axios', async () => {
      mockedAxios.request.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      await expect(client.request('GET', 'http://localhost/api')).rejects.toThrow('ECONNREFUSED');
    });
  });
});
