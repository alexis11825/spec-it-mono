import { ExecutionContext } from '@nestjs/common';
import { ThrottlerException, ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';
import { Reflector } from '@nestjs/core';

/**
 * Test del guard UserAwareThrottlerGuard con dependencias mockeadas.
 * Se testea la lógica de getTracker y throwThrottlingException.
 */

describe('UserAwareThrottlerGuard', () => {
  const mockOptions: ThrottlerModuleOptions = [
    { name: 'short', ttl: 1000, limit: 3 },
    { name: 'medium', ttl: 60000, limit: 100 },
  ];
  const mockStorage: Partial<ThrottlerStorage> = {};
  const reflector = new Reflector();

  function createGuard() {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { UserAwareThrottlerGuard } = require('./user-aware-throttler.guard');
    return new UserAwareThrottlerGuard(mockOptions, mockStorage as ThrottlerStorage, reflector);
  }

  function makeRequest(overrides: Record<string, any> = {}) {
    return {
      user: undefined,
      ip: '127.0.0.1',
      connection: { remoteAddress: '127.0.0.1' },
      path: '/api/test',
      ...overrides,
    };
  }

  function makeContext(req: any = makeRequest()): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  }

  describe('getTracker', () => {
    it('debe retornar tracker basado en userId si el usuario está autenticado', async () => {
      const guard = createGuard();
      const req = makeRequest({ user: { id: 42 } });

      const tracker = await (guard as any).getTracker(req);

      expect(tracker).toBe('user:42');
    });

    it('debe retornar tracker basado en IP si no hay usuario', async () => {
      const guard = createGuard();
      const req = makeRequest({ user: undefined, ip: '10.0.0.1' });

      const tracker = await (guard as any).getTracker(req);

      expect(tracker).toBe('ip:10.0.0.1');
    });

    it('debe usar connection.remoteAddress como fallback de IP', async () => {
      const guard = createGuard();
      const req = makeRequest({ ip: undefined, connection: { remoteAddress: '192.168.1.1' } });

      const tracker = await (guard as any).getTracker(req);

      expect(tracker).toBe('ip:192.168.1.1');
    });

    it('debe retornar "ip:unknown" si no hay IP ni usuario', async () => {
      const guard = createGuard();
      const req = makeRequest({ ip: undefined, connection: undefined });

      const tracker = await (guard as any).getTracker(req);

      expect(tracker).toBe('ip:unknown');
    });

    it('debe priorizar userId sobre IP', async () => {
      const guard = createGuard();
      const req = makeRequest({ user: { id: 99 }, ip: '10.0.0.1' });

      const tracker = await (guard as any).getTracker(req);

      expect(tracker).toBe('user:99');
    });
  });

  describe('throwThrottlingException', () => {
    it('debe lanzar ThrottlerException', async () => {
      const guard = createGuard();
      const req = makeRequest();
      const context = makeContext(req);
      const throttlerLimitDetail = { limit: 100, ttl: 60000 } as any;

      await expect(
        (guard as any).throwThrottlingException(context, throttlerLimitDetail),
      ).rejects.toThrow(ThrottlerException);
    });

    it('debe loguear evento de seguridad con datos del request', async () => {
      const guard = createGuard();
      const securitySpy = jest.spyOn((guard as any).securityLogger, 'security').mockImplementation(() => undefined);

      const req = makeRequest({ user: { id: 5 }, ip: '10.0.0.1', path: '/api/v1/orders' });
      const context = makeContext(req);
      const throttlerLimitDetail = { limit: 100, ttl: 60000 } as any;

      try {
        await (guard as any).throwThrottlingException(context, throttlerLimitDetail);
      } catch {
        // Se espera ThrottlerException; el foco del test es el log de seguridad.
      }

      expect(securitySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'RATE_LIMIT_EXCEEDED',
          userId: 5,
          ip: '10.0.0.1',
          details: expect.objectContaining({
            limit: 100,
            ttl: 60000,
            path: '/api/v1/orders',
          }),
        }),
      );

      securitySpy.mockRestore();
    });
  });
});
