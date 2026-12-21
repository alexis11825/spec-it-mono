import { RevokedToken } from './revoked-token.entity';

describe('RevokedToken entity', () => {
  it('debe crear una instancia con campos asignados', () => {
    const entity = new RevokedToken();
    entity.id = 1;
    entity.token = 'some.jwt.token';
    entity.expiresAt = new Date('2026-12-31');
    entity.createdAt = new Date('2026-01-01');

    expect(entity.id).toBe(1);
    expect(entity.token).toBe('some.jwt.token');
    expect(entity.expiresAt).toEqual(new Date('2026-12-31'));
    expect(entity.createdAt).toEqual(new Date('2026-01-01'));
  });

  it('debe permitir asignar token de hasta 500 caracteres', () => {
    const entity = new RevokedToken();
    const longToken = 'a'.repeat(500);
    entity.token = longToken;
    expect(entity.token).toBe(longToken);
  });

  it('debe permitir id autogenerado (undefined antes de persistir)', () => {
    const entity = new RevokedToken();
    entity.token = 'token';
    entity.expiresAt = new Date();

    expect(entity.id).toBeUndefined();
  });
});
