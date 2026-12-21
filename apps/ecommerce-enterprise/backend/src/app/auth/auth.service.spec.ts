import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { OutboxService } from '@project/outbox';
import { RolesService } from '../roles/roles.service';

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
  passwordHash: '$2b$10$hashedpassword',
  refreshTokenHash: null,
  activo: true,
  emailVerificado: true,
  activationToken: null,
  activationTokenExpiresAt: null,
  mfaEnabled: false,
  totpSecret: null,
  resetToken: null,
  resetTokenExpiresAt: null,
  rol: 'customer',
  segmento: null,
  notas: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  version: 1,
};

const mockAdminUser: User = {
  ...mockUser,
  id: 2,
  email: 'admin@test.com',
  rol: 'admin',
};

function makePartialUser(overrides: Partial<User> = {}): User {
  return { ...mockUser, ...overrides } as User;
}

// ── Mock factories ───────────────────────────────────────────────────

const mockUsersService = {
  obtenerPorEmail: jest.fn(),
  obtenerEntidadPorId: jest.fn(),
  obtenerPorActivationToken: jest.fn(),
  obtenerPorResetToken: jest.fn(),
  crear: jest.fn(),
  actualizarVerificacion: jest.fn(),
  actualizarActivationToken: jest.fn(),
  actualizarResetToken: jest.fn(),
  actualizarPasswordYResetToken: jest.fn(),
};

const mockJwtService = {
  sign: jest.fn().mockReturnValue('signed-jwt-token'),
  verify: jest.fn(),
};

const mockBlacklist = {
  revocar: jest.fn().mockResolvedValue(undefined),
  estaRevocado: jest.fn().mockResolvedValue(false),
};

const mockOutbox = {
  guardar: jest.fn().mockResolvedValue('mock-outbox-msg-id'),
  guardarTransaccional: jest.fn().mockResolvedValue('mock-outbox-msg-id'),
};

// Set required env vars so getRequiredEnv doesn't throw
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';

// ── Tests ────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: TokenBlacklistService, useValue: mockBlacklist },
        { provide: OutboxService, useValue: mockOutbox },
        {
          provide: RolesService,
          useValue: {
            nombresDeRolesValidos: jest.fn().mockResolvedValue(['admin', 'customer', 'usuario']),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  // ── login ───────────────────────────────────────────────────────

  describe('login', () => {
    it('debe retornar tokens con credenciales válidas', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      mockJwtService.sign.mockReturnValueOnce('access-tok').mockReturnValueOnce('refresh-tok');

      const result = await service.login({ email: 'alexis@test.com', password: 'password123' });

      expect(result).toHaveProperty('access_token', 'access-tok');
      expect(result).toHaveProperty('refresh_token', 'refresh-tok');
      expect(result.usuario).toMatchObject({
        id: mockUser.id,
        email: mockUser.email,
        nombre: mockUser.nombre,
        rol: mockUser.rol,
      });
      expect(mockJwtService.sign).toHaveBeenCalledTimes(2);
    });

    it('debe llamar obtenerPorEmail con el email correcto', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      mockJwtService.sign.mockReturnValueOnce('a').mockReturnValueOnce('r');

      await service.login({ email: 'alexis@test.com', password: 'password123' });

      expect(mockUsersService.obtenerPorEmail).toHaveBeenCalledWith('alexis@test.com');
    });

    it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(null);

      await expect(
        service.login({ email: 'noexiste@test.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });

    it('debe lanzar UnauthorizedException si la contraseña es incorrecta', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(false);

      await expect(
        service.login({ email: 'alexis@test.com', password: 'wrong-password' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException si la cuenta está desactivada', async () => {
      const inactiveUser = makePartialUser({ activo: false });
      mockUsersService.obtenerPorEmail.mockResolvedValue(inactiveUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);

      await expect(
        service.login({ email: 'alexis@test.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException si el email no está verificado', async () => {
      const unverifiedUser = makePartialUser({ emailVerificado: false, activo: true });
      mockUsersService.obtenerPorEmail.mockResolvedValue(unverifiedUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);

      await expect(
        service.login({ email: 'alexis@test.com', password: 'password123' }),
      ).rejects.toThrow('Debes verificar tu email antes de iniciar sesión');
    });

    it('no debe generar tokens si las credenciales son inválidas', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(null);

      try {
        await service.login({ email: 'bad@test.com', password: 'wrong' });
      } catch {
        // expected
      }

      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });

    it('R2: debe lanzar UnauthorizedException si admin no tiene MFA habilitado (PCI DSS Req. 8.3)', async () => {
      const adminNoMfa = makePartialUser({ rol: 'admin', mfaEnabled: false });
      mockUsersService.obtenerPorEmail.mockResolvedValue(adminNoMfa);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);

      await expect(
        service.login({ email: 'admin@test.com', password: 'password123' }),
      ).rejects.toThrow('MFA es obligatorio para cuentas de administrador');

      expect(mockJwtService.sign).not.toHaveBeenCalled();
    });

    it('R2: debe permitir login a admin con MFA habilitado', async () => {
      const adminWithMfa = makePartialUser({ rol: 'admin', mfaEnabled: true });
      mockUsersService.obtenerPorEmail.mockResolvedValue(adminWithMfa);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      mockJwtService.sign.mockReturnValueOnce('a').mockReturnValueOnce('r');

      const result = await service.login({ email: 'admin@test.com', password: 'password123' });

      expect(result).toHaveProperty('access_token', 'a');
      expect(result).toHaveProperty('refresh_token', 'r');
    });

    it('R2: debe permitir login a customer sin MFA', async () => {
      const customerNoMfa = makePartialUser({ rol: 'customer', mfaEnabled: false });
      mockUsersService.obtenerPorEmail.mockResolvedValue(customerNoMfa);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      mockJwtService.sign.mockReturnValueOnce('a').mockReturnValueOnce('r');

      const result = await service.login({ email: 'alexis@test.com', password: 'password123' });

      expect(result).toHaveProperty('access_token', 'a');
    });
  });

  // ── registrar ───────────────────────────────────────────────────

  describe('registrar', () => {
    it('debe registrar un usuario nuevo con activo:false y emailVerificado:false', async () => {
      const newUser = makePartialUser({ id: 10, email: 'nuevo@test.com', activo: false, emailVerificado: false, activationToken: expect.any(String) });
      mockUsersService.crear.mockResolvedValue(newUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'hash').mockResolvedValueOnce('hashed-new-password');

      const result = await service.registrar({
        nombre: 'Nuevo',
        email: 'nuevo@test.com',
        password: 'password123',
      });

      expect(result).toHaveProperty('mensaje');
      expect(result).toHaveProperty('email', 'nuevo@test.com');
      expect(mockUsersService.crear).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'Nuevo',
          email: 'nuevo@test.com',
          rol: 'customer',
          activo: false,
          emailVerificado: false,
          activationToken: expect.any(String),
          activationTokenExpiresAt: expect.any(Date),
        }),
      );
    });

    it('debe publicar evento user.registered en Redis', async () => {
      const newUser = makePartialUser({ id: 10, email: 'nuevo@test.com', activo: false, emailVerificado: false, activationToken: 'test-token' });
      mockUsersService.crear.mockResolvedValue(newUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'hash').mockResolvedValueOnce('hashed');

      await service.registrar({ nombre: 'Test', email: 't@t.com', password: 'pass' });

      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'user.registered',
        expect.objectContaining({
          userId: expect.any(Number),
          email: expect.any(String),
          nombre: expect.any(String),
          activationToken: expect.any(String),
        }),
      );
    });

    it('debe propagar ConflictException si el email ya existe', async () => {
      mockUsersService.crear.mockRejectedValue(
        new ConflictException('El email ya está registrado'),
      );

      await expect(
        service.registrar({ nombre: 'Dup', email: 'alexis@test.com', password: 'password123' }),
      ).rejects.toThrow(ConflictException);
    });

    it('debe hashear la contraseña antes de crear el usuario', async () => {
      mockUsersService.crear.mockResolvedValue(mockUser);
      const bcrypt = require('bcrypt');
      const hashSpy = jest.spyOn(bcrypt, 'hash').mockResolvedValueOnce('hashed-pass');

      await service.registrar({ nombre: 'Test', email: 't@t.com', password: 'mypassword' });

      expect(hashSpy).toHaveBeenCalledWith('mypassword', 12);
      expect(mockUsersService.crear).toHaveBeenCalledWith(
        expect.objectContaining({ passwordHash: 'hashed-pass' }),
      );
    });
  });

  // ── verificarEmail ──────────────────────────────────────────────

  describe('verificarEmail', () => {
    it('debe activar la cuenta con un token válido', async () => {
      const unverifiedUser = makePartialUser({ emailVerificado: false, activo: false, activationToken: 'valid-token' });
      mockUsersService.obtenerPorActivationToken.mockResolvedValue(unverifiedUser);

      const result = await service.verificarEmail('valid-token');

      expect(result.mensaje).toContain('verificado');
      expect(mockUsersService.actualizarVerificacion).toHaveBeenCalledWith(unverifiedUser.id);
    });

    it('debe lanzar BadRequestException si el token es inválido', async () => {
      mockUsersService.obtenerPorActivationToken.mockResolvedValue(null);

      await expect(service.verificarEmail('bad-token')).rejects.toThrow(BadRequestException);
    });

    it('debe retornar mensaje amigable si el email ya fue verificado', async () => {
      const verifiedUser = makePartialUser({ emailVerificado: true, activationToken: null });
      mockUsersService.obtenerPorActivationToken.mockResolvedValue(verifiedUser);

      const result = await service.verificarEmail('any-token');

      expect(result.mensaje).toContain('ya fue verificado');
    });

    it('debe lanzar BadRequestException si no se proporciona token', async () => {
      await expect(service.verificarEmail('')).rejects.toThrow(BadRequestException);
    });

    it('debe lanzar BadRequestException si el token expiró', async () => {
      const expiredUser = makePartialUser({
        emailVerificado: false,
        activo: false,
        activationToken: 'expired-token',
        activationTokenExpiresAt: new Date(Date.now() - 60000),
      });
      mockUsersService.obtenerPorActivationToken.mockResolvedValue(expiredUser);

      await expect(service.verificarEmail('expired-token')).rejects.toThrow('El token de verificación ha expirado');
      expect(mockUsersService.actualizarActivationToken).toHaveBeenCalledWith(expiredUser.id, null, null);
    });
  });

  // ── reenviarVerificacion ────────────────────────────────────────

  describe('reenviarVerificacion', () => {
    it('debe reenviar email de verificación', async () => {
      const unverifiedUser = makePartialUser({ emailVerificado: false, activo: false, activationToken: 'old-token' });
      mockUsersService.obtenerPorEmail.mockResolvedValue(unverifiedUser);

      const result = await service.reenviarVerificacion('alexis@test.com');

      expect(result.mensaje).toContain('reenviado');
      expect(mockUsersService.actualizarActivationToken).toHaveBeenCalledWith(unverifiedUser.id, expect.any(String), expect.any(Date));
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'user.registered',
        expect.objectContaining({
          userId: unverifiedUser.id,
          email: unverifiedUser.email,
          nombre: unverifiedUser.nombre,
          activationToken: expect.any(String),
        }),
      );
    });

    it('debe lanzar NotFoundException si el email no existe', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(null);

      await expect(service.reenviarVerificacion('no@existe.com')).rejects.toThrow(NotFoundException);
    });

    it('debe lanzar BadRequestException si el email ya fue verificado', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(mockUser);

      await expect(service.reenviarVerificacion('alexis@test.com')).rejects.toThrow(BadRequestException);
    });
  });

  // ── refrescar ──────────────────────────────────────────────────

  describe('refrescar', () => {
    const validPayload = { sub: 1, email: 'alexis@test.com', rol: 'customer' };

    it('debe retornar nuevos tokens con refresh token válido', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockJwtService.verify.mockReturnValueOnce(validPayload);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);
      mockJwtService.sign.mockReturnValueOnce('new-access').mockReturnValueOnce('new-refresh');

      const result = await service.refrescar('valid-refresh-token');

      expect(result).toHaveProperty('access_token', 'new-access');
      expect(result).toHaveProperty('refresh_token', 'new-refresh');
      expect(mockBlacklist.revocar).toHaveBeenCalledWith('valid-refresh-token');
    });

    it('debe lanzar UnauthorizedException si el refresh token está revocado', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(true);

      await expect(
        service.refrescar('revoked-refresh-token'),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockJwtService.verify).not.toHaveBeenCalled();
    });

    it('debe lanzar UnauthorizedException si el refresh token es inválido/expirado', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockJwtService.verify.mockImplementationOnce(() => {
        throw new Error('jwt expired');
      });

      await expect(
        service.refrescar('expired-refresh-token'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException si el usuario ya no existe', async () => {
      mockBlacklist.estaRevocado.mockResolvedValueOnce(false);
      mockJwtService.verify.mockReturnValueOnce(validPayload);
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(null);

      await expect(
        service.refrescar('valid-but-user-gone'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ── obtenerPerfil ──────────────────────────────────────────────

  describe('obtenerPerfil', () => {
    it('debe retornar el perfil del usuario', async () => {
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const perfil = await service.obtenerPerfil(1);

      expect(perfil).toMatchObject({
        id: mockUser.id,
        email: mockUser.email,
        nombre: mockUser.nombre,
        rol: mockUser.rol,
      });
    });

    it('debe incluir emailVerificado en el perfil', async () => {
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(mockUser);

      const perfil = await service.obtenerPerfil(1);

      expect(perfil.emailVerificado).toBe(true);
    });

    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      mockUsersService.obtenerEntidadPorId.mockResolvedValueOnce(null);

      await expect(service.obtenerPerfil(999)).rejects.toThrow(NotFoundException);
    });
  });

  // ── cerrarSesion ───────────────────────────────────────────────

  describe('cerrarSesion', () => {
    it('debe revocar access token y refresh token', async () => {
      const result = await service.cerrarSesion('access-tok', 'refresh-tok');

      expect(result).toEqual({ cerrado: true });
      expect(mockBlacklist.revocar).toHaveBeenCalledWith('access-tok');
      expect(mockBlacklist.revocar).toHaveBeenCalledWith('refresh-tok');
    });

    it('debe revocar solo el access token si no hay refresh token', async () => {
      const result = await service.cerrarSesion('access-tok');

      expect(result).toEqual({ cerrado: true });
      expect(mockBlacklist.revocar).toHaveBeenCalledTimes(1);
    });
  });

  // ── toPayload (cobertura indirecta vía generarTokens) ────────

  describe('toPayload (via generarTokens)', () => {
    it('debe mapear todos los campos del usuario al payload', async () => {
      const fullUser = makePartialUser({
        apellido: 'López',
        telefono: '+53555000000',
        avatar: 'https://avatar.url/pic.png',
        monedaPreferida: 'USD',
        idiomaPreferido: 'en',
        notificacionesEmail: false,
        notificacionesOrdenes: false,
        direcciones: [{ ciudad: 'Santiago' }],
      });
      mockUsersService.obtenerPorEmail.mockResolvedValue(fullUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      mockJwtService.sign.mockReturnValueOnce('a').mockReturnValueOnce('r');

      const result = await service.login({ email: 'alexis@test.com', password: 'pass' });

      expect(result.usuario).toMatchObject({
        id: fullUser.id,
        email: fullUser.email,
        nombre: fullUser.nombre,
        apellido: 'López',
        telefono: '+53555000000',
        avatar: 'https://avatar.url/pic.png',
        rol: fullUser.rol,
        monedaPreferida: 'USD',
        idiomaPreferido: 'en',
        notificacionesEmail: false,
        notificacionesOrdenes: false,
        direcciones: [{ ciudad: 'Santiago' }],
      });
    });

    it('debe incluir emailVerificado en el payload', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValue(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      mockJwtService.sign.mockReturnValueOnce('a').mockReturnValueOnce('r');

      const result = await service.login({ email: 'alexis@test.com', password: 'pass' });

      expect(result.usuario.emailVerificado).toBe(true);
    });
  });

  // ── solicitarResetPassword ─────────────────────────────────────

  describe('solicitarResetPassword', () => {
    it('debe generar token y actualizar resetToken del usuario', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValueOnce(mockUser);
      mockUsersService.actualizarResetToken.mockResolvedValueOnce(undefined);

      const result = await service.solicitarResetPassword('alexis@test.com');

      expect(result.mensaje).toContain('email');
      expect(mockUsersService.actualizarResetToken).toHaveBeenCalledWith(
        mockUser.id,
        expect.any(String),
        expect.any(Date),
      );
      expect(mockOutbox.guardar).toHaveBeenCalledWith(
        'user.registered',
        expect.objectContaining({
          userId: mockUser.id,
          resetToken: expect.any(String),
          tipo: 'password-reset',
        }),
      );
    });

    it('debe retornar el mismo mensaje si el email no existe (seguridad)', async () => {
      mockUsersService.obtenerPorEmail.mockResolvedValueOnce(null);

      const result = await service.solicitarResetPassword('no@existe.com');

      expect(result.mensaje).toContain('email');
      expect(mockUsersService.actualizarResetToken).not.toHaveBeenCalled();
      expect(mockOutbox.guardar).not.toHaveBeenCalled();
    });
  });

  // ── resetPassword ──────────────────────────────────────────────

  describe('resetPassword', () => {
    it('debe restablecer contraseña con token válido', async () => {
      const userWithResetToken = makePartialUser({
        resetToken: 'valid-reset-token',
        resetTokenExpiresAt: new Date(Date.now() + 3600000),
      });
      mockUsersService.obtenerPorResetToken.mockResolvedValueOnce(userWithResetToken);
      mockUsersService.actualizarPasswordYResetToken.mockResolvedValueOnce(undefined);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'hash').mockResolvedValueOnce('new-hashed-pass');

      const result = await service.resetPassword('valid-reset-token', 'newPassword123');

      expect(result.mensaje).toContain('restablecida');
      expect(mockUsersService.actualizarPasswordYResetToken).toHaveBeenCalledWith(
        userWithResetToken.id,
        'new-hashed-pass',
      );
    });

    it('debe lanzar BadRequestException si faltan token o password', async () => {
      await expect(service.resetPassword('', 'pass')).rejects.toThrow(BadRequestException);
      await expect(service.resetPassword('tok', '')).rejects.toThrow(BadRequestException);
    });

    it('debe lanzar BadRequestException si el token es inválido', async () => {
      mockUsersService.obtenerPorResetToken.mockResolvedValueOnce(null);

      await expect(service.resetPassword('bad-token', 'newPass')).rejects.toThrow(BadRequestException);
    });

    it('debe lanzar BadRequestException si el token expiró', async () => {
      const expiredUser = makePartialUser({
        resetToken: 'expired-token',
        resetTokenExpiresAt: new Date(Date.now() - 1000),
      });
      mockUsersService.obtenerPorResetToken.mockResolvedValueOnce(expiredUser);
      mockUsersService.actualizarResetToken.mockResolvedValueOnce(undefined);

      await expect(service.resetPassword('expired-token', 'newPass')).rejects.toThrow('El token de recuperación ha expirado');
      expect(mockUsersService.actualizarResetToken).toHaveBeenCalledWith(expiredUser.id, null, null);
    });
  });
});
