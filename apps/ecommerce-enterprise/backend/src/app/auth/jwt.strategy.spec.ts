import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy, JwtPayload } from './jwt.strategy';
import { UsersService } from '../users/users.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { User } from '../users/user.entity';

// ── Helpers ──────────────────────────────────────────────────────────

const mockUser: User = {
  id: 1,
  nombre: 'Alexis',
  apellido: 'García',
  telefono: '+53555123456',
  avatar: null,
  direcciones: null,
  monedaPreferida: 'CUP',
  idiomaPreferido: 'es',
  notificacionesEmail: true,
  notificacionesOrdenes: true,
  email: 'alexis@test.com',
  passwordHash: 'hashed',
  refreshTokenHash: null,
  activo: true,
  emailVerificado: false,
  activationToken: null,
  activationTokenExpiresAt: null,
  resetToken: null,
  resetTokenExpiresAt: null,
  mfaEnabled: false,
  totpSecret: null,
  rol: 'customer',
  segmento: null,
  notas: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  version: 1,
};

// ── Mock factories ───────────────────────────────────────────────────

const mockUsersService = {
  obtenerEntidadPorId: jest.fn(),
};

const mockBlacklist = {
  estaRevocado: jest.fn(),
};

// Set required env vars so getRequiredEnv doesn't throw
process.env.JWT_SECRET = 'test-jwt-secret';

// ── Tests ────────────────────────────────────────────────────────────

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.JWT_SECRET_PREVIOUS;
    strategy = new JwtStrategy(
      mockUsersService as any,
      mockBlacklist as any,
    );
  });

  afterEach(() => {
    delete process.env.JWT_SECRET_PREVIOUS;
  });

  it('debe estar definido', () => {
    expect(strategy).toBeDefined();
  });

  it('R3: debe aceptar JWT_SECRET_PREVIOUS para rotación sin downtime', () => {
    process.env.JWT_SECRET_PREVIOUS = 'old-secret-1,old-secret-2';
    const rotatedStrategy = new JwtStrategy(
      mockUsersService as any,
      mockBlacklist as any,
    );
    expect(rotatedStrategy).toBeDefined();
    // Verify previousSecrets is populated
    expect((rotatedStrategy as any).previousSecrets).toEqual(['old-secret-1', 'old-secret-2']);
  });

  it('R3: debe funcionar sin JWT_SECRET_PREVIOUS (solo clave actual)', () => {
    expect((strategy as any).previousSecrets).toEqual([]);
  });

  // ── validate ───────────────────────────────────────────────────

  describe('validate', () => {
    const payload: JwtPayload = { sub: 1, email: 'alexis@test.com', rol: 'customer' };

    it('debe retornar el payload del usuario si el token es válido y no está revocado', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      const result = await strategy.validate(req, payload);

      expect(result).toEqual({
        id: payload.sub,
        email: payload.email,
        rol: payload.rol,
      });
    });

    it('debe lanzar UnauthorizedException si el token está revocado', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(true);

      const req = { headers: { authorization: 'Bearer revoked-token' } };
      await expect(strategy.validate(req, payload)).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException con mensaje "Token revocado"', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(true);

      const req = { headers: { authorization: 'Bearer revoked-token' } };
      await expect(strategy.validate(req, payload)).rejects.toThrow('Token revocado');
    });

    it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(null);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      await expect(strategy.validate(req, payload)).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException con mensaje "Usuario no válido" si el usuario no existe', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(null);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      await expect(strategy.validate(req, payload)).rejects.toThrow('Usuario no válido');
    });

    it('debe lanzar UnauthorizedException si el usuario está inactivo', async () => {
      const inactiveUser = { ...mockUser, activo: false };
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(inactiveUser);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      await expect(strategy.validate(req, payload)).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException con mensaje "Usuario no válido" si el usuario está inactivo', async () => {
      const inactiveUser = { ...mockUser, activo: false };
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(inactiveUser);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      await expect(strategy.validate(req, payload)).rejects.toThrow('Usuario no válido');
    });

    it('debe verificar la lista negra con el token extraído del header', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const req = { headers: { authorization: 'Bearer my-jwt-token' } };
      await strategy.validate(req, payload);

      expect(mockBlacklist.estaRevocado).toHaveBeenCalledWith('my-jwt-token');
    });

    it('debe llamar obtenerEntidadPorId con el sub del payload', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      await strategy.validate(req, payload);

      expect(mockUsersService.obtenerEntidadPorId).toHaveBeenCalledWith(payload.sub);
    });

    it('debe manejar request sin header authorization', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const req = { headers: {} };
      await strategy.validate(req, payload);

      // Token vacío es falsy, no se llama al blacklist
      expect(mockBlacklist.estaRevocado).not.toHaveBeenCalled();
    });

    it('debe retornar solo id, email y rol (sin datos sensibles)', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const req = { headers: { authorization: 'Bearer valid-token' } };
      const result = await strategy.validate(req, payload);

      expect(Object.keys(result)).toEqual(['id', 'email', 'rol']);
      expect((result as any).passwordHash).toBeUndefined();
    });

    it('debe funcionar con payload de rol admin', async () => {
      const adminPayload: JwtPayload = { sub: 2, email: 'admin@test.com', rol: 'admin' };
      const adminUser = { ...mockUser, id: 2, email: 'admin@test.com', rol: 'admin' };
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(adminUser);

      const req = { headers: { authorization: 'Bearer admin-token' } };
      const result = await strategy.validate(req, adminPayload);

      expect(result.rol).toBe('admin');
    });
  });
});
