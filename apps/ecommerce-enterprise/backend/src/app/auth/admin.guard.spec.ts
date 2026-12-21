import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  let guard: AdminGuard;
  let jwtService: jest.Mocked<JwtService>;

  beforeEach(() => {
    jwtService = {
      verifyAsync: jest.fn(),
    } as unknown as jest.Mocked<JwtService>;
    guard = new AdminGuard(jwtService);
  });

  function makeContext(opts?: { authHeader?: string; cookieToken?: string }): ExecutionContext {
    const headers: Record<string, string> = {};
    if (opts?.authHeader) headers.authorization = opts.authHeader;
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers,
          cookies: opts?.cookieToken ? { access_token: opts.cookieToken } : {},
        }),
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  }

  it('debe lanzar UnauthorizedException si no hay token', async () => {
    await expect(guard.canActivate(makeContext())).rejects.toThrow(UnauthorizedException);
  });

  it('debe lanzar UnauthorizedException si el token es inválido', async () => {
    jwtService.verifyAsync.mockRejectedValueOnce(new Error('bad token'));
    await expect(guard.canActivate(makeContext({ authHeader: 'Bearer bad' }))).rejects.toThrow(
      'Token inválido o expirado',
    );
  });

  it('debe lanzar UnauthorizedException si el rol no es admin', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: 1, email: 'u@t.com', rol: 'customer' });
    await expect(guard.canActivate(makeContext({ authHeader: 'Bearer token' }))).rejects.toThrow(
      'Se requiere rol de administrador',
    );
  });

  it('debe permitir acceso si el rol es admin via Authorization header', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: 1, email: 'a@t.com', rol: 'admin' });
    const result = await guard.canActivate(makeContext({ authHeader: 'Bearer token' }));
    expect(result).toBe(true);
  });

  it('debe permitir acceso si el rol es admin via cookie', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: 1, email: 'a@t.com', rol: 'admin' });
    const result = await guard.canActivate(makeContext({ cookieToken: 'cookie-token' }));
    expect(result).toBe(true);
  });

  it('debe usar JWT_SECRET para verificar', async () => {
    process.env.JWT_SECRET = 'test-secret';
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: 1, email: 'a@t.com', rol: 'admin' });
    await guard.canActivate(makeContext({ authHeader: 'Bearer t' }));
    expect(jwtService.verifyAsync).toHaveBeenCalledWith('t', expect.objectContaining({ secret: 'test-secret' }));
    delete process.env.JWT_SECRET;
  });

  it('debe preferir cookie sobre Authorization header', async () => {
    process.env.JWT_SECRET = 'test-secret';
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: 1, email: 'a@t.com', rol: 'admin' });
    await guard.canActivate(makeContext({ authHeader: 'Bearer hdr', cookieToken: 'ck' }));
    expect(jwtService.verifyAsync).toHaveBeenCalledWith(
      'ck',
      expect.objectContaining({}),
    );
    delete process.env.JWT_SECRET;
  });
});
