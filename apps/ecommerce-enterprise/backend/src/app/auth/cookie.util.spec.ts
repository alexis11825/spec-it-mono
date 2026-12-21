import { generarCookieAuth, limpiarCookiesAuth, CookieOptions } from './cookie.util';

describe('cookie.util', () => {
  let mockRes: { cookie: jest.Mock };

  beforeEach(() => {
    mockRes = { cookie: jest.fn() } as any;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('generarCookieAuth', () => {
    it('debe establecer access_token y refresh_token', () => {
      generarCookieAuth(mockRes as any, 'access-tok', 'refresh-tok');

      expect(mockRes.cookie).toHaveBeenCalledTimes(2);
      expect(mockRes.cookie).toHaveBeenCalledWith('access_token', 'access-tok', expect.objectContaining({ httpOnly: true }));
      expect(mockRes.cookie).toHaveBeenCalledWith('refresh_token', 'refresh-tok', expect.objectContaining({ httpOnly: true }));
    });

    it('debe establecer maxAge de 15 minutos para access_token', () => {
      generarCookieAuth(mockRes as any, 'access-tok', 'refresh-tok');

      const accessTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'access_token');
      expect(accessTokenCall[2].maxAge).toBe(15 * 60 * 1000);
    });

    it('debe establecer maxAge de 7 días para refresh_token', () => {
      generarCookieAuth(mockRes as any, 'access-tok', 'refresh-tok');

      const refreshTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'refresh_token');
      expect(refreshTokenCall[2].maxAge).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it('debe establecer path /api/v1/auth/refresh para refresh_token', () => {
      generarCookieAuth(mockRes as any, 'access-tok', 'refresh-tok');

      const refreshTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'refresh_token');
      expect(refreshTokenCall[2].path).toBe('/api/v1/auth/refresh');
    });

    it('debe establecer path / para access_token', () => {
      generarCookieAuth(mockRes as any, 'access-tok', 'refresh-tok');

      const accessTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'access_token');
      expect(accessTokenCall[2].path).toBe('/');
    });
  });

  describe('limpiarCookiesAuth', () => {
    it('debe llamar cookie con maxAge 0 para access_token', () => {
      limpiarCookiesAuth(mockRes as any);

      const accessTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'access_token');
      expect(accessTokenCall).toBeTruthy();
      expect(accessTokenCall[1]).toBe('');
      expect(accessTokenCall[2].maxAge).toBe(0);
    });

    it('debe llamar cookie con maxAge 0 para refresh_token', () => {
      limpiarCookiesAuth(mockRes as any);

      const refreshTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'refresh_token');
      expect(refreshTokenCall).toBeTruthy();
      expect(refreshTokenCall[1]).toBe('');
      expect(refreshTokenCall[2].maxAge).toBe(0);
    });

    it('debe establecer path /api/v1/auth/refresh para refresh_token al limpiar', () => {
      limpiarCookiesAuth(mockRes as any);

      const refreshTokenCall = mockRes.cookie.mock.calls.find((c: any[]) => c[0] === 'refresh_token');
      expect(refreshTokenCall[2].path).toBe('/api/v1/auth/refresh');
    });
  });

  describe('CookieOptions', () => {
    it('debe tener httpOnly true', () => {
      expect(CookieOptions.httpOnly).toBe(true);
    });

    it('debe tener path /', () => {
      expect(CookieOptions.path).toBe('/');
    });

    it('B3: debe tener sameSite strict en producción', () => {
      process.env.NODE_ENV = 'production';
      jest.resetModules();
      const { CookieOptions: prodOpts } = require('./cookie.util');
      expect(prodOpts.sameSite).toBe('strict');
      delete process.env.NODE_ENV;
    });

    it('B3: debe tener sameSite lax en desarrollo', () => {
      process.env.NODE_ENV = 'development';
      jest.resetModules();
      const { CookieOptions: devOpts } = require('./cookie.util');
      expect(devOpts.sameSite).toBe('lax');
      delete process.env.NODE_ENV;
    });

    it('B3: debe tener secure true en producción', () => {
      process.env.NODE_ENV = 'production';
      jest.resetModules();
      const { CookieOptions: prodOpts } = require('./cookie.util');
      expect(prodOpts.secure).toBe(true);
      delete process.env.NODE_ENV;
    });

    it('B3: debe tener secure false en desarrollo', () => {
      process.env.NODE_ENV = 'development';
      jest.resetModules();
      const { CookieOptions: devOpts } = require('./cookie.util');
      expect(devOpts.secure).toBe(false);
      delete process.env.NODE_ENV;
    });
  });
});
