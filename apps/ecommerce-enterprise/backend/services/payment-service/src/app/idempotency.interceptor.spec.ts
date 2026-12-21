import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import { IDEMPOTENCIA_REQUERIDA } from './idempotency.decorator';
import { RedisService } from '@project/redis';

/** Handler de la allowlist: simula `@RequiereIdempotencia()`. */
const handlerRequerido = () => undefined;
Reflect.defineMetadata(IDEMPOTENCIA_REQUERIDA, true, handlerRequerido);

/** Handler sin decorador: la clave es opcional. */
const handlerOpcional = () => undefined;

describe('IdempotencyInterceptor (payment-service)', () => {
  let interceptor: IdempotencyInterceptor;
  let redis: jest.Mocked<any>;

  beforeEach(() => {
    redis = {
      getStrict: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      setNxStrict: jest.fn().mockResolvedValue(true),
      del: jest.fn().mockResolvedValue(undefined),
    };
    interceptor = new IdempotencyInterceptor(redis);
    (interceptor as any).lockEsperaMs = 1;
    (interceptor as any).lockReintentos = 2;
  });

  function makeContext(
    headers: Record<string, string> = {},
    opciones: { requerida?: boolean; metodo?: string } = {},
  ) {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers,
          method: opciones.metodo ?? 'POST',
          route: { path: '/payments/create' },
        }),
      }),
      getHandler: () => (opciones.requerida ? handlerRequerido : handlerOpcional),
      getClass: () => class {},
    } as any;
  }

  describe('sin idempotency key', () => {
    it('debe pasar sin tocar Redis si el handler no exige la clave', async () => {
      const next = { handle: jest.fn(() => of('ok')) };
      const result$ = await interceptor.intercept(makeContext(), next);

      expect(result$).toBeDefined();
      expect(next.handle).toHaveBeenCalled();
      expect(redis.getStrict).not.toHaveBeenCalled();
    });

    it('debe rechazar con 400 si el handler exige la clave', async () => {
      await expect(
        interceptor.intercept(makeContext({}, { requerida: true }), { handle: () => of('ok') }),
      ).rejects.toThrow(BadRequestException);
      expect(redis.setNxStrict).not.toHaveBeenCalled();
    });

    it('debe ignorar GET sin decorador aunque traiga clave', async () => {
      const next = { handle: jest.fn(() => of('ok')) };
      await interceptor.intercept(makeContext({}, { metodo: 'GET' }), next);
      expect(redis.getStrict).not.toHaveBeenCalled();
    });
  });

  describe('validación de la clave', () => {
    it('debe rechazar claves con formato inválido', async () => {
      await expect(
        interceptor.intercept(makeContext({ 'x-idempotency-key': 'corta' }), { handle: () => of('ok') }),
      ).rejects.toThrow(BadRequestException);
    });

    it('debe rechazar claves con espacios o >100 caracteres', async () => {
      await expect(
        interceptor.intercept(makeContext({ 'x-idempotency-key': 'a'.repeat(101) }), { handle: () => of('ok') }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  it('debe retornar la respuesta cacheada sin ejecutar el handler', async () => {
    redis.getStrict.mockResolvedValueOnce(JSON.stringify({ id: 1 }));
    const next = { handle: jest.fn(() => of('nuevo')) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-0001' }),
      next,
    );
    let valor: any;
    result$.subscribe(v => (valor = v));

    expect(valor).toEqual({ id: 1 });
    expect(next.handle).not.toHaveBeenCalled();
  });

  it('debe adquirir el lock atómico y cachear la respuesta con la ruta en la clave', async () => {
    const next = { handle: () => of({ data: 'nuevo' }) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-0002' }, { requerida: true }),
      next,
    );
    result$.subscribe();
    await new Promise(r => setTimeout(r, 10));

    expect(redis.setNxStrict).toHaveBeenCalledWith(
      expect.stringContaining('idempotency:POST:/payments/create:'),
      '1',
      60,
    );
    expect(redis.set).toHaveBeenCalledWith(
      expect.stringContaining(':respuesta'),
      expect.any(String),
      86400,
    );
  });

  it('debe devolver la cache si aparece mientras espera el lock', async () => {
    redis.setNxStrict.mockResolvedValueOnce(false);
    redis.getStrict
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(JSON.stringify({ id: 9 }));
    const next = { handle: jest.fn(() => of('nuevo')) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-wait' }),
      next,
    );
    let valor: any;
    result$.subscribe(v => (valor = v));

    expect(valor).toEqual({ id: 9 });
    expect(next.handle).not.toHaveBeenCalled();
  });

  it('debe lanzar ConflictException si el lock nunca se libera', async () => {
    redis.getStrict.mockResolvedValue(null);
    redis.setNxStrict.mockResolvedValue(false);

    await expect(
      interceptor.intercept(makeContext({ 'x-idempotency-key': 'key-busy' }), { handle: () => of('ok') }),
    ).rejects.toThrow(ConflictException);
  });

  it('debe liberar el lock si el handler falla', async () => {
    const next = { handle: () => throwError(() => new Error('boom')) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-error' }),
      next,
    );
    await expect(
      new Promise((resolve, reject) => result$.subscribe({ next: resolve, error: reject })),
    ).rejects.toThrow('boom');
    await new Promise(r => setTimeout(r, 10));

    expect(redis.del).toHaveBeenCalledWith(expect.stringContaining(':lock'));
  });

  describe('Redis caído', () => {
    it('debe fallar cerrado (503) si la ruta exige la clave', async () => {
      redis.getStrict.mockRejectedValueOnce(new Error('redis down'));

      await expect(
        interceptor.intercept(
          makeContext({ 'x-idempotency-key': 'key-503a' }, { requerida: true }),
          { handle: () => of('ok') },
        ),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('debe fallar cerrado (503) si el lock no se puede tomar', async () => {
      redis.getStrict.mockResolvedValueOnce(null);
      redis.setNxStrict.mockRejectedValueOnce(new Error('redis down'));

      await expect(
        interceptor.intercept(
          makeContext({ 'x-idempotency-key': 'key-503-lock' }, { requerida: true }),
          { handle: () => of('ok') },
        ),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('debe seguir en modo degradado si la clave es opcional', async () => {
      redis.getStrict.mockRejectedValueOnce(new Error('redis down'));
      redis.setNxStrict.mockRejectedValueOnce(new Error('redis down'));
      const next = { handle: jest.fn(() => of('ok')) };

      const result$ = await interceptor.intercept(makeContext({ 'x-idempotency-key': 'key-opta' }), next);
      let valor: any;
      result$.subscribe(v => (valor = v));

      expect(valor).toBe('ok');
      expect(next.handle).toHaveBeenCalled();
    });
  });
});
