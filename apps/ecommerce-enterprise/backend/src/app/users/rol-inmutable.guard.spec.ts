import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { RolInmutableGuard } from './rol-inmutable.guard';

function contextoCon(body: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ body }) }),
  } as unknown as ExecutionContext;
}

describe('RolInmutableGuard', () => {
  let guard: RolInmutableGuard;

  beforeEach(() => {
    guard = new RolInmutableGuard();
  });

  it('permite una actualización normal del perfil', () => {
    expect(guard.canActivate(contextoCon({ nombre: 'Alexis' }))).toBe(true);
  });

  it('permite un body vacío', () => {
    expect(guard.canActivate(contextoCon({}))).toBe(true);
  });

  it('permite un body ausente', () => {
    expect(guard.canActivate(contextoCon(undefined))).toBe(true);
  });

  it('rechaza con 403 cualquier intento de enviar rol', () => {
    expect(() => guard.canActivate(contextoCon({ rol: 'admin' }))).toThrow(ForbiddenException);
  });

  it('rechaza el rol incluso mezclado con campos legítimos', () => {
    expect(() =>
      guard.canActivate(contextoCon({ nombre: 'Alexis', email: 'a@b.cu', rol: 'admin' })),
    ).toThrow(ForbiddenException);
  });

  it('rechaza el rol aunque venga como null (el campo está presente)', () => {
    expect(() => guard.canActivate(contextoCon({ rol: null }))).toThrow(ForbiddenException);
  });

  it('no confunde otros campos que contienen "rol" en el nombre', () => {
    expect(guard.canActivate(contextoCon({ rolesPermitidos: ['admin'] }))).toBe(true);
  });
});
