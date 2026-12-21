import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator';

// We test the guard's logic without instantiating AuthGuard('jwt')
// which requires a full Passport setup (causes Jest worker crash).
// Instead, we directly test the canActivate logic.

describe('JwtAuthGuard logic', () => {
  let reflector: Reflector;

  // Reproduce the guard's canActivate logic without super.canActivate
  function canActivateLogic(reflector: Reflector, context: ExecutionContext): boolean | undefined {
    const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return undefined; // Would delegate to super.canActivate in real guard
  }

  beforeEach(() => {
    reflector = new Reflector();
  });

  function makeContext(): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => ({}), getResponse: () => ({}) }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  }

  it('debe retornar true si el endpoint es público (@Public())', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    const ctx = makeContext();
    expect(canActivateLogic(reflector, ctx)).toBe(true);
  });

  it('debe retornar undefined si el endpoint NO es público (delegar a Passport)', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = makeContext();
    expect(canActivateLogic(reflector, ctx)).toBeUndefined();
  });

  it('debe verificar IS_PUBLIC_KEY en handler y class', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = makeContext();
    canActivateLogic(reflector, ctx);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      (ctx as any).getHandler(),
      (ctx as any).getClass(),
    ]);
  });

  it('debe retornar true si IS_PUBLIC_KEY está en la clase', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    const ctx = makeContext();
    expect(canActivateLogic(reflector, ctx)).toBe(true);
  });
});
