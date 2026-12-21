import { GmailApiProvider, GmailApiConfig, EmailMessage } from './gmail-api.provider';

describe('GmailApiProvider', () => {
  const validConfig: GmailApiConfig = {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    refreshToken: 'test-refresh-token',
  };

  let provider: GmailApiProvider;

  beforeEach(() => {
    jest.clearAllMocks();
    provider = new GmailApiProvider(validConfig);
  });

  it('debe estar definido', () => {
    expect(provider).toBeDefined();
  });

  describe('encodeEmail', () => {
    it('debe codificar un email simple en base64url', () => {
      const msg: EmailMessage = {
        from: 'sender@test.com',
        to: 'recipient@test.com',
        subject: 'Hola mundo',
        text: 'Contenido del mensaje',
      };

      const encoded = (provider as any).encodeEmail(msg);

      expect(encoded).toBeDefined();
      expect(typeof encoded).toBe('string');
      expect(encoded.length).toBeGreaterThan(0);

      // Decodificar y verificar campos
      const decoded = Buffer.from(encoded, 'base64url').toString('utf-8');
      expect(decoded).toContain('From: sender@test.com');
      expect(decoded).toContain('To: recipient@test.com');
      expect(decoded).toContain('Content-Type: text/plain; charset=utf-8');
      expect(decoded).toContain('Contenido del mensaje');
    });

    it('debe codificar el asunto en formato RFC 2047 (Base64)', () => {
      const msg: EmailMessage = {
        from: 'a@b.com',
        to: 'c@d.com',
        subject: 'Verificación',
        text: 'Test',
      };

      const encoded = (provider as any).encodeEmail(msg);
      const decoded = Buffer.from(encoded, 'base64url').toString('utf-8');

      // El subject debe estar codificado como =?utf-8?B?...?=
      expect(decoded).toMatch(/Subject: =\?utf-8\?B\?/);
    });

    it('debe usar CRLF como separador de líneas', () => {
      const msg: EmailMessage = {
        from: 'a@b.com',
        to: 'c@d.com',
        subject: 'Test',
        text: 'Body',
      };

      const encoded = (provider as any).encodeEmail(msg);
      const decoded = Buffer.from(encoded, 'base64url').toString('utf-8');

      expect(decoded).toContain('\r\n');
    });

    it('debe incluir headers MIME-Version y Content-Transfer-Encoding', () => {
      const msg: EmailMessage = {
        from: 'a@b.com',
        to: 'c@d.com',
        subject: 'Test',
        text: 'Body',
      };

      const encoded = (provider as any).encodeEmail(msg);
      const decoded = Buffer.from(encoded, 'base64url').toString('utf-8');

      expect(decoded).toContain('MIME-Version: 1.0');
      expect(decoded).toContain('Content-Transfer-Encoding: 7bit');
    });
  });

  describe('getAccessToken', () => {
    it('debe retornar token cacheado si aún no expira', async () => {
      // Simular token cacheado
      (provider as any).cachedAccessToken = 'cached-token';
      (provider as any).tokenExpiresAt = Date.now() + 3600000; // 1h en el futuro

      const token = await (provider as any).getAccessToken();

      expect(token).toBe('cached-token');
    });

    it('debe solicitar nuevo token si el cache expiró', async () => {
      // Token expirado
      (provider as any).cachedAccessToken = 'expired-token';
      (provider as any).tokenExpiresAt = Date.now() - 1000; // ya expiró

      // Mock httpsRequest
      const mockResponse = JSON.stringify({
        access_token: 'new-access-token',
        expires_in: 3600,
      });
      jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      const token = await (provider as any).getAccessToken();

      expect(token).toBe('new-access-token');
      expect((provider as any).cachedAccessToken).toBe('new-access-token');
    });

    it('debe lanzar error si OAuth retorna error', async () => {
      (provider as any).cachedAccessToken = null;
      (provider as any).tokenExpiresAt = 0;

      const mockResponse = JSON.stringify({
        error: 'invalid_grant',
        error_description: 'Bad request',
      });
      jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      await expect((provider as any).getAccessToken()).rejects.toThrow('OAuth token error');
    });

    it('debe cachear el token con expiración 60s antes del tiempo real', async () => {
      (provider as any).cachedAccessToken = null;
      (provider as any).tokenExpiresAt = 0;

      const mockResponse = JSON.stringify({
        access_token: 'fresh-token',
        expires_in: 3600,
      });
      jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      await (provider as any).getAccessToken();

      const expectedExpiry = Date.now() + (3600 - 60) * 1000;
      expect((provider as any).tokenExpiresAt).toBeGreaterThanOrEqual(expectedExpiry - 100);
      expect((provider as any).tokenExpiresAt).toBeLessThanOrEqual(expectedExpiry + 100);
    });

    it('debe enviar client_id, client_secret y refresh_token en el body', async () => {
      (provider as any).cachedAccessToken = null;
      (provider as any).tokenExpiresAt = 0;

      const mockResponse = JSON.stringify({
        access_token: 'new-token',
        expires_in: 3600,
      });
      const httpsRequestSpy = jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      await (provider as any).getAccessToken();

      const callArgs = httpsRequestSpy.mock.calls[0];
      const body = callArgs[1] as string;

      expect(body).toContain('client_id=test-client-id');
      expect(body).toContain('client_secret=test-client-secret');
      expect(body).toContain('refresh_token=test-refresh-token');
      expect(body).toContain('grant_type=refresh_token');
    });
  });

  describe('send', () => {
    const testMsg: EmailMessage = {
      from: 'sender@test.com',
      to: 'recipient@test.com',
      subject: 'Test email',
      text: 'Hello world',
    };

    it('debe retornar success con messageId si el envío es exitoso', async () => {
      jest.spyOn(provider as any, 'getAccessToken').mockResolvedValue('valid-token');
      jest.spyOn(provider as any, 'postMessage').mockResolvedValue('msg-123');

      const result = await provider.send(testMsg);

      expect(result).toEqual({ success: true, messageId: 'msg-123' });
    });

    it('debe retornar error si el envío falla', async () => {
      jest.spyOn(provider as any, 'getAccessToken').mockRejectedValue(new Error('Auth failed'));

      const result = await provider.send(testMsg);

      expect(result).toEqual({ success: false, error: 'Auth failed' });
    });

    it('debe llamar getAccessToken y postMessage en orden', async () => {
      const tokenSpy = jest.spyOn(provider as any, 'getAccessToken').mockResolvedValue('valid-token');
      const postSpy = jest.spyOn(provider as any, 'postMessage').mockResolvedValue('msg-456');

      await provider.send(testMsg);

      expect(tokenSpy).toHaveBeenCalled();
      expect(postSpy).toHaveBeenCalledWith('valid-token', expect.any(String));
    });
  });

  describe('verify', () => {
    it('debe retornar true si puede obtener access token', async () => {
      jest.spyOn(provider as any, 'getAccessToken').mockResolvedValue('valid-token');

      const result = await provider.verify();

      expect(result).toBe(true);
    });

    it('debe retornar false si falla al obtener access token', async () => {
      jest.spyOn(provider as any, 'getAccessToken').mockRejectedValue(new Error('Failed'));

      const result = await provider.verify();

      expect(result).toBe(false);
    });
  });

  describe('postMessage', () => {
    it('debe retornar messageId si la API responde correctamente', async () => {
      const mockResponse = JSON.stringify({ id: 'msg-789' });
      jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      const result = await (provider as any).postMessage('access-token', 'raw-base64');

      expect(result).toBe('msg-789');
    });

    it('debe lanzar error si la API retorna error en el body', async () => {
      const mockResponse = JSON.stringify({
        error: { code: 403, message: 'Forbidden' },
      });
      jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      await expect(
        (provider as any).postMessage('access-token', 'raw-base64'),
      ).rejects.toThrow('Gmail API error: 403');
    });

    it('debe enviar Authorization header con Bearer token', async () => {
      const mockResponse = JSON.stringify({ id: 'msg-000' });
      const httpsSpy = jest.spyOn(provider as any, 'httpsRequest').mockResolvedValue(mockResponse);

      await (provider as any).postMessage('my-token', 'raw-data');

      const callOptions = httpsSpy.mock.calls[0][0] as Record<string, any>;
      expect(callOptions.headers.Authorization).toBe('Bearer my-token');
      expect(callOptions.hostname).toBe('gmail.googleapis.com');
      expect(callOptions.path).toBe('/gmail/v1/users/me/messages/send');
      expect(callOptions.method).toBe('POST');
    });
  });
});
