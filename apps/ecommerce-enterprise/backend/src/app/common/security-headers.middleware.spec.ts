import { SecurityHeadersMiddleware } from './security-headers.middleware';

describe('SecurityHeadersMiddleware', () => {
  let middleware: SecurityHeadersMiddleware;
  let mockResponse: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockResponse = { setHeader: jest.fn(), locals: {} };
    mockNext = jest.fn();
    middleware = new SecurityHeadersMiddleware();
  });

  afterEach(() => {
    delete process.env.NODE_ENV;
    delete process.env.CORS_ORIGINS;
  });

  it('debe generar nonce CSP en res.locals', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    expect(mockResponse.locals.cspNonce).toBeDefined();
    expect(mockResponse.locals.cspNonce.length).toBeGreaterThan(0);
  });

  it('debe establecer CSP con nonce en script-src y style-src', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    const nonce = mockResponse.locals.cspNonce;
    expect(mockResponse.setHeader).toHaveBeenCalledWith(
      'Content-Security-Policy',
      expect.stringContaining(`'nonce-${nonce}'`),
    );
  });

  it('no debe incluir unsafe-inline en CSP', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    const call = (mockResponse.setHeader as jest.Mock).mock.calls.find(
      (c: any[]) => c[0] === 'Content-Security-Policy',
    );
    expect(call[1]).not.toContain('unsafe-inline');
  });

  it('debe establecer X-XSS-Protection en "0"', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    expect(mockResponse.setHeader).toHaveBeenCalledWith('X-XSS-Protection', '0');
  });

  it('debe establecer X-Frame-Options en DENY', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    expect(mockResponse.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
  });

  it('en producción debe establecer HSTS con preload', () => {
    process.env.NODE_ENV = 'production';
    middleware.use({} as any, mockResponse as any, mockNext);
    expect(mockResponse.setHeader).toHaveBeenCalledWith(
      'Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload',
    );
  });

  it('en desarrollo no debe establecer HSTS', () => {
    process.env.NODE_ENV = 'development';
    middleware.use({} as any, mockResponse as any, mockNext);
    expect(mockResponse.setHeader).not.toHaveBeenCalledWith('Strict-Transport-Security', expect.anything());
  });

  it('debe llamar next()', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    expect(mockNext).toHaveBeenCalled();
  });

  it('B2: CSP img-src no debe contener data: URIs (previene XSS vía SVG embebido)', () => {
    middleware.use({} as any, mockResponse as any, mockNext);
    const call = (mockResponse.setHeader as jest.Mock).mock.calls.find(
      (c: any[]) => c[0] === 'Content-Security-Policy',
    );
    const csp = call[1] as string;
    const imgSrcMatch = csp.match(/img-src\s+([^;]+)/);
    expect(imgSrcMatch).toBeTruthy();
    const imgSrc = imgSrcMatch![1].trim();
    expect(imgSrc).not.toContain('data:');
    expect(imgSrc).toContain("'self'");
    expect(imgSrc).toContain('https:');
  });
});
