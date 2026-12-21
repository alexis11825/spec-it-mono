import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

describe('OptionalJwtAuthGuard', () => {
  let guard: OptionalJwtAuthGuard;

  beforeEach(() => {
    guard = new OptionalJwtAuthGuard();
  });

  it('deja pasar la petición como anónima si no hay usuario', () => {
    expect(guard.handleRequest(new Error('No auth token'), false)).toBeNull();
  });

  it('deja pasar la petición como anónima si el token es inválido', () => {
    expect(guard.handleRequest(null, undefined)).toBeNull();
  });

  it('expone el usuario cuando el token es válido', () => {
    const user = { id: 5, rol: 'customer' };
    expect(guard.handleRequest(null, user)).toEqual(user);
  });
});
