import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import { IDEMPOTENCIA_REQUERIDA } from './idempotency.decorator';

/** Handler de la allowlist: simula `@RequiereIdempotencia()`. */
const handlerRequerido = () => undefined;
Reflect.defineMetadata(IDEMPOTENCIA_REQUERIDA, true, handlerRequerido);
const handlerOpcional = () => undefined;

describe('IdempotencyInterceptor (order-service)', () => {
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
          route: { path: '/orders' },
        }),
      }),
      getHandler: () => (opciones.requerida ? handlerRequerido : handlerOpcional),
      getClass: () => class {},
    } as any;
  }

  it('debe pasar sin clave si el handler no la exige', async () => {
    const next = { handle: jest.fn(() => of({ id: 1 })) };
    const result$ = await interceptor.intercept(makeContext(), next);

    expect(result$).toBeDefined();
    expect(next.handle).toHaveBeenCalled();
    expect(redis.getStrict).not.toHaveBeenCalled();
  });

  it('debe exigir la clave en el alta de orden (400 sin header)', async () => {
    await expect(
      interceptor.intercept(makeContext({}, { requerida: true }), { handle: () => of({ id: 1 }) }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe retornar la respuesta cacheada sin ejecutar el handler', async () => {
    redis.getStrict.mockResolvedValueOnce(JSON.stringify({ id: 5, status: 'draft' }));
    const next = { handle: jest.fn(() => of({ id: 6 })) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-1234' }, { requerida: true }),
      next,
    );
    let valor: any;
    result$.subscribe(v => (valor = v));

    expect(valor).toEqual({ id: 5, status: 'draft' });
    expect(next.handle).not.toHaveBeenCalled();
    expect(redis.setNxStrict).not.toHaveBeenCalled();
  });

  it('debe adquirir el lock con prefijo de order-service y ejecutar el handler', async () => {
    const response = { id: 5, status: 'draft' };
    const next = { handle: jest.fn(() => of(response)) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-new-1' }, { requerida: true }),
      next,
    );
    let valor: any;
    result$.subscribe(v => (valor = v));
    await new Promise(r => setTimeout(r, 10));

    expect(valor).toEqual(response);
    expect(redis.setNxStrict).toHaveBeenCalledWith(
      expect.stringContaining('idempotency:order:POST:/orders:'),
      '1',
      60,
    );
    expect(redis.set).toHaveBeenCalledWith(
      expect.stringContaining(':respuesta'),
      JSON.stringify(response),
      86400,
    );
  });

  it('debe devolver la cache si aparece durante los reintentos', async () => {
    redis.setNxStrict.mockResolvedValue(false);
    redis.getStrict
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(JSON.stringify({ id: 10 }));
    const next = { handle: jest.fn(() => of({})) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-busy' }),
      next,
    );
    let valor: any;
    result$.subscribe(v => (valor = v));

    expect(valor).toEqual({ id: 10 });
    expect(next.handle).not.toHaveBeenCalled();
  });

  it('debe lanzar ConflictException si el lock nunca se libera', async () => {
    redis.getStrict.mockResolvedValue(null);
    redis.setNxStrict.mockResolvedValue(false);

    await expect(
      interceptor.intercept(makeContext({ 'x-idempotency-key': 'key-stuck' }), { handle: () => of({}) }),
    ).rejects.toThrow(ConflictException);
  });

  it('debe liberar el lock si el handler falla', async () => {
    const next = { handle: () => throwError(() => new Error('fallo interno')) };
    const result$ = await interceptor.intercept(
      makeContext({ 'x-idempotency-key': 'key-error' }),
      next,
    );
    await expect(
      new Promise((resolve, reject) => result$.subscribe({ next: resolve, error: reject })),
    ).rejects.toThrow('fallo interno');
    await new Promise(r => setTimeout(r, 10));

    expect(redis.del).toHaveBeenCalledWith(expect.stringContaining(':lock'));
  });

  it('debe fallar cerrado (503) si Redis no responde y la clave es obligatoria', async () => {
    redis.getStrict.mockRejectedValueOnce(new Error('Redis down'));

    await expect(
      interceptor.intercept(makeContext({ 'x-idempotency-key': 'key-redis-err' }, { requerida: true }), {
        handle: () => of({ id: 99 }),
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('debe continuar en modo degradado si Redis falla y la clave es opcional', async () => {
    redis.getStrict.mockRejectedValueOnce(new Error('Redis down'));
    redis.setNxStrict.mockRejectedValueOnce(new Error('Redis down'));
    const next = { handle: jest.fn(() => of({ id: 88 })) };

    const result$ = await interceptor.intercept(makeContext({ 'x-idempotency-key': 'key-nx-err' }), next);
    let valor: any;
    result$.subscribe(v => (valor = v));

    expect(valor).toEqual({ id: 88 });
    expect(next.handle).toHaveBeenCalled();
  });
});
