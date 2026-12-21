import { RequestContextMiddleware } from './request-context.middleware';
import { requestContextStorage, getRequestContext } from './request-context';

describe('RequestContextMiddleware', () => {
  let middleware: RequestContextMiddleware;
  let mockReq: any;
  let mockRes: any;
  let capturedContext: any;

  beforeEach(() => {
    middleware = new RequestContextMiddleware();
    capturedContext = undefined;
  });

  function runMiddleware(req: any, res: any): Promise<void> {
    return new Promise((resolve) => {
      middleware.use(req, res, () => {
        capturedContext = getRequestContext();
        resolve();
      });
    });
  }

  it('debe estar definido', () => {
    expect(middleware).toBeDefined();
  });

  it('debe propagar el header Authorization', async () => {
    mockReq = { headers: { authorization: 'Bearer token123' }, cookies: {} };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.authorization).toBe('Bearer token123');
  });

  it('debe construir Authorization desde cookie access_token si no hay header', async () => {
    mockReq = { headers: {}, cookies: { access_token: 'cookie-token' } };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.authorization).toBe('Bearer cookie-token');
  });

  it('debe preferir el header Authorization sobre la cookie', async () => {
    mockReq = { headers: { authorization: 'Bearer header-token' }, cookies: { access_token: 'cookie-token' } };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.authorization).toBe('Bearer header-token');
  });

  it('debe usar el correlationId del header si está presente', async () => {
    mockReq = { headers: { 'x-correlation-id': 'corr-123' }, cookies: {} };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.correlationId).toBe('corr-123');
  });

  it('debe generar un correlationId UUID si no se proporciona', async () => {
    mockReq = { headers: {}, cookies: {} };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.correlationId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('debe establecer X-Correlation-ID en la respuesta', async () => {
    mockReq = { headers: {}, cookies: {} };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Correlation-ID', expect.stringMatching(/^[0-9a-f-]{36}$/));
  });

  it('debe usar el correlationId del header en la respuesta si está presente', async () => {
    mockReq = { headers: { 'x-correlation-id': 'corr-abc' }, cookies: {} };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Correlation-ID', 'corr-abc');
  });

  it('debe propagar el idempotencyKey del header', async () => {
    mockReq = { headers: { 'x-idempotency-key': 'idem-456' }, cookies: {} };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.idempotencyKey).toBe('idem-456');
  });

  it('debe manejar request sin cookies', async () => {
    mockReq = { headers: { authorization: 'Bearer tok' } };
    mockRes = { setHeader: jest.fn() };

    await runMiddleware(mockReq, mockRes);

    expect(capturedContext?.authorization).toBe('Bearer tok');
  });

  it('debe llamar next()', async () => {
    mockReq = { headers: {}, cookies: {} };
    mockRes = { setHeader: jest.fn() };
    let nextCalled = false;

    await new Promise<void>((resolve) => {
      middleware.use(mockReq, mockRes, () => {
        nextCalled = true;
        resolve();
      });
    });

    expect(nextCalled).toBe(true);
  });
});
