import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { ServiceJwtGuard } from './service-jwt.guard';

const SECRET = 'secreto-de-prueba';
const OTRO_SECRETO = 'otro-secreto';

interface FakeRequest {
  url: string;
  headers: Record<string, string>;
  user?: { id: number; email?: string; rol?: string };
}

function crearRequest(url: string, authorization?: string): FakeRequest {
  const headers: Record<string, string> = {};
  if (authorization) headers.authorization = authorization;
  return { url, headers };
}

function contextoDe(request: FakeRequest): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('ServiceJwtGuard', () => {
  let guard: ServiceJwtGuard;
  let reflector: { getAllAndOverride: jest.Mock };

  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    reflector = { getAllAndOverride: jest.fn().mockReturnValue(undefined) };
    guard = new ServiceJwtGuard(reflector as unknown as Reflector);
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
  });

  it('permite rutas marcadas con @Public()', () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    expect(guard.canActivate(contextoDe(crearRequest('/api/v1/payments/webhook')))).toBe(true);
  });

  it('permite los endpoints de health', () => {
    expect(guard.canActivate(contextoDe(crearRequest('/health')))).toBe(true);
    expect(guard.canActivate(contextoDe(crearRequest('/health/readiness')))).toBe(true);
  });

  it('permite el scrape de /metrics sin JWT', () => {
    expect(guard.canActivate(contextoDe(crearRequest('/metrics')))).toBe(true);
    expect(guard.canActivate(contextoDe(crearRequest('/metrics?format=prometheus')))).toBe(true);
  });

  it('no confunde una ruta con prefijo /metrics-foo con el endpoint de métricas', () => {
    expect(() => guard.canActivate(contextoDe(crearRequest('/metrics-foo')))).toThrow(UnauthorizedException);
  });

  it('rechaza con 401 si el servicio no tiene JWT_SECRET', () => {
    delete process.env.JWT_SECRET;
    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/orders')))).toThrow(UnauthorizedException);
  });

  it('rechaza con 401 una petición sin cabecera Authorization', () => {
    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/orders')))).toThrow(UnauthorizedException);
  });

  it('rechaza con 401 un esquema que no es Bearer', () => {
    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/orders', 'Basic abc')))).toThrow(UnauthorizedException);
  });

  it('rechaza con 401 un token firmado con otra clave', () => {
    const token = jwt.sign({ sub: 1, rol: 'admin' }, OTRO_SECRETO);
    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/orders', `Bearer ${token}`)))).toThrow(UnauthorizedException);
  });

  it('rechaza con 401 un token expirado', () => {
    const token = jwt.sign({ sub: 1, rol: 'customer' }, SECRET, { expiresIn: -10 });
    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/orders', `Bearer ${token}`)))).toThrow(UnauthorizedException);
  });

  it('rechaza con 401 un token sin sub', () => {
    const token = jwt.sign({ email: 'a@b.cu', rol: 'customer' }, SECRET);
    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/orders', `Bearer ${token}`)))).toThrow(UnauthorizedException);
  });

  it('acepta un token válido y publica el usuario en la petición', () => {
    const token = jwt.sign({ sub: 42, email: 'a@b.cu', rol: 'customer' }, SECRET);
    const request = crearRequest('/api/v1/orders', `Bearer ${token}`);

    expect(guard.canActivate(contextoDe(request))).toBe(true);
    expect(request.user).toEqual({ id: 42, email: 'a@b.cu', rol: 'customer' });
  });

  it('rechaza con 403 si el rol no está entre los requeridos', () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => (key === 'roles' ? ['admin'] : undefined));
    const token = jwt.sign({ sub: 7, rol: 'customer' }, SECRET);

    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/coupons', `Bearer ${token}`)))).toThrow(ForbiddenException);
  });

  it('permite el paso si el rol está entre los requeridos', () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => (key === 'roles' ? ['admin'] : undefined));
    const token = jwt.sign({ sub: 7, rol: 'admin' }, SECRET);

    expect(guard.canActivate(contextoDe(crearRequest('/api/v1/coupons', `Bearer ${token}`)))).toBe(true);
  });

  it('normaliza un sub en formato texto a número', () => {
    const token = jwt.sign({ sub: '42', email: 'a@b.cu', rol: 'customer' }, SECRET);
    const request = crearRequest('/api/v1/orders', `Bearer ${token}`);

    expect(guard.canActivate(contextoDe(request))).toBe(true);
    expect(request.user?.id).toBe(42);
  });

  it('acepta una petición aunque no traiga url', () => {
    const token = jwt.sign({ sub: 1, rol: 'customer' }, SECRET);
    const request = { headers: { authorization: `Bearer ${token}` } } as unknown as FakeRequest;

    expect(guard.canActivate(contextoDe(request))).toBe(true);
  });

  it('permite el paso si la lista de roles requeridos está vacía', () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => (key === 'roles' ? [] : undefined));
    const token = jwt.sign({ sub: 7, rol: 'customer' }, SECRET);

    expect(guard.canActivate(contextoDe(crearRequest('/api/v1/coupons', `Bearer ${token}`)))).toBe(true);
  });

  it('rechaza con 403 si el token no trae rol y la ruta exige uno', () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => (key === 'roles' ? ['admin'] : undefined));
    const token = jwt.sign({ sub: 7 }, SECRET);

    expect(() => guard.canActivate(contextoDe(crearRequest('/api/v1/coupons', `Bearer ${token}`)))).toThrow(
      ForbiddenException,
    );
  });
});
