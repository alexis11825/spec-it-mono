import { BadRequestException } from '@nestjs/common';
import { CsrfMiddleware } from './csrf.middleware';

describe('CsrfMiddleware', () => {
  let middleware: CsrfMiddleware;
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    middleware = new CsrfMiddleware();
    mockRes = { cookie: jest.fn() };
    mockNext = jest.fn();
  });

  describe('métodos seguros (GET, HEAD, OPTIONS)', () => {
    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
      it(`debe establecer cookie csrf_token en ${method}`, () => {
        mockReq = { method, cookies: {} };
        middleware.use(mockReq, mockRes, mockNext);
        expect(mockRes.cookie).toHaveBeenCalledWith(
          'csrf_token', expect.any(String), expect.objectContaining({ httpOnly: false }),
        );
        expect(mockNext).toHaveBeenCalled();
      });
    }
  });

  describe('métodos mutantes (POST, PATCH, PUT, DELETE)', () => {
    it('debe lanzar BadRequestException si no hay cookie csrf_token', () => {
      mockReq = { method: 'POST', cookies: {}, headers: {} };
      expect(() => middleware.use(mockReq, mockRes, mockNext)).toThrow(BadRequestException);
    });

    it('debe lanzar BadRequestException si no hay header x-csrf-token', () => {
      mockReq = { method: 'POST', cookies: { csrf_token: 'abc' }, headers: {} };
      expect(() => middleware.use(mockReq, mockRes, mockNext)).toThrow(BadRequestException);
    });

    it('debe lanzar BadRequestException si cookie y header no coinciden', () => {
      mockReq = { method: 'POST', cookies: { csrf_token: 'abc' }, headers: { 'x-csrf-token': 'xyz' } };
      expect(() => middleware.use(mockReq, mockRes, mockNext)).toThrow(BadRequestException);
    });

    it('debe lanzar BadRequestException (no RangeError) si tienen distinta longitud', () => {
      mockReq = { method: 'POST', cookies: { csrf_token: 'a'.repeat(64) }, headers: { 'x-csrf-token': 'short' } };
      expect(() => middleware.use(mockReq, mockRes, mockNext)).toThrow(BadRequestException);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('debe llamar next si cookie y header coinciden', () => {
      mockReq = { method: 'POST', cookies: { csrf_token: 'match-token' }, headers: { 'x-csrf-token': 'match-token' } };
      middleware.use(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalled();
    });

    for (const method of ['PATCH', 'PUT', 'DELETE']) {
      it(`debe validar CSRF en ${method}`, () => {
        mockReq = { method, cookies: { csrf_token: 'tok' }, headers: { 'x-csrf-token': 'tok' } };
        middleware.use(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
      });
    }
  });
});
