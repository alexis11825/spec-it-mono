import { requestContextStorage, getRequestContext, RequestContext } from './request-context';

describe('request-context', () => {
  afterEach(() => {
    // Limpiar cualquier almacenamiento residual entre tests
  });

  describe('getRequestContext', () => {
    it('debe retornar undefined fuera de un contexto AsyncLocalStorage', () => {
      const result = getRequestContext();

      expect(result).toBeUndefined();
    });

    it('debe retornar el contexto dentro de AsyncLocalStorage.run()', () => {
      const ctx: RequestContext = {
        authorization: 'Bearer test-token',
        correlationId: 'corr-123',
        idempotencyKey: 'idem-456',
      };

      requestContextStorage.run(ctx, () => {
        const result = getRequestContext();

        expect(result).toEqual(ctx);
      });
    });

    it('debe retornar el contexto con solo authorization', () => {
      const ctx: RequestContext = {
        authorization: 'Bearer abc',
      };

      requestContextStorage.run(ctx, () => {
        const result = getRequestContext();

        expect(result?.authorization).toBe('Bearer abc');
        expect(result?.correlationId).toBeUndefined();
      });
    });

    it('debe retornar undefined después de salir del contexto', () => {
      const ctx: RequestContext = { correlationId: 'temp' };

      requestContextStorage.run(ctx, () => {
        // Dentro del contexto
        expect(getRequestContext()).toBeDefined();
      });

      // Fuera del contexto
      expect(getRequestContext()).toBeUndefined();
    });

    it('debe mantener contextos separados para llamadas anidadas', () => {
      const outerCtx: RequestContext = { correlationId: 'outer' };
      const innerCtx: RequestContext = { correlationId: 'inner' };

      requestContextStorage.run(outerCtx, () => {
        expect(getRequestContext()?.correlationId).toBe('outer');

        requestContextStorage.run(innerCtx, () => {
          expect(getRequestContext()?.correlationId).toBe('inner');
        });

        expect(getRequestContext()?.correlationId).toBe('outer');
      });
    });
  });

  describe('requestContextStorage', () => {
    it('debe ser una instancia de AsyncLocalStorage', () => {
      expect(requestContextStorage).toBeDefined();
      expect(typeof requestContextStorage.run).toBe('function');
      expect(typeof requestContextStorage.getStore).toBe('function');
    });

    it('debe permitir almacenar y recuperar contexto completo', () => {
      const ctx: RequestContext = {
        authorization: 'Bearer full-test',
        correlationId: 'corr-full',
        idempotencyKey: 'idem-full',
      };

      requestContextStorage.run(ctx, () => {
        const stored = requestContextStorage.getStore();

        expect(stored).toEqual(ctx);
      });
    });

    it('debe retornar undefined del getStore fuera de un run', () => {
      expect(requestContextStorage.getStore()).toBeUndefined();
    });
  });
});
