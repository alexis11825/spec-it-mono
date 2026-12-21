import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';

const mockAuthService = {
  login: jest.fn(),
  registrar: jest.fn(),
  verificarEmail: jest.fn(),
  reenviarVerificacion: jest.fn(),
  refrescar: jest.fn(),
  obtenerPerfil: jest.fn(),
  cerrarSesion: jest.fn(),
  solicitarResetPassword: jest.fn(),
  resetPassword: jest.fn(),
};

const mockMfaService = {
  configurarMfa: jest.fn(),
  verificarCodigo: jest.fn(),
  activarMfa: jest.fn(),
  desactivarMfa: jest.fn(),
};

const mockRes = {
  cookie: jest.fn().mockReturnThis(),
  clearCookie: jest.fn().mockReturnThis(),
};

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: MfaService, useValue: mockMfaService },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('debe estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('login', () => {
    it('debe retornar usuario y setear cookies', async () => {
      const dto = { email: 'user@test.com', password: 'pass' };
      mockAuthService.login.mockResolvedValueOnce({
        access_token: 'a', refresh_token: 'r',
        usuario: { id: 1, email: dto.email, nombre: 'User', rol: 'customer' },
      });

      const result = await controller.login(dto, mockRes);
      expect(result.usuario).toBeDefined();
      expect(result.usuario.rol).toBe('customer');
      expect(mockRes.cookie).toHaveBeenCalled();
    });
  });

  describe('registrar', () => {
    it('debe retornar mensaje de verificación sin JWT', async () => {
      const dto = { nombre: 'Test', email: 'test@test.com', password: 'pass123' };
      mockAuthService.registrar.mockResolvedValueOnce({
        mensaje: 'Cuenta creada. Revisa tu email para verificar tu cuenta.',
        email: 'test@test.com',
      });

      const result = await controller.registrar(dto);
      expect(result.mensaje).toContain('verificar');
      expect(result.email).toBe('test@test.com');
      expect(mockRes.cookie).not.toHaveBeenCalled();
    });
  });

  describe('verificarEmail', () => {
    it('debe llamar al servicio con el token', async () => {
      mockAuthService.verificarEmail.mockResolvedValueOnce({
        mensaje: 'Email verificado correctamente. Ya puedes iniciar sesión.',
      });

      const result = await controller.verificarEmail('valid-token');
      expect(mockAuthService.verificarEmail).toHaveBeenCalledWith('valid-token');
      expect(result.mensaje).toContain('verificado');
    });
  });

  describe('reenviarVerificacion', () => {
    it('debe llamar al servicio con el email', async () => {
      mockAuthService.reenviarVerificacion.mockResolvedValueOnce({
        mensaje: 'Se ha reenviado el email de verificación.',
      });

      const result = await controller.reenviarVerificacion('test@test.com');
      expect(mockAuthService.reenviarVerificacion).toHaveBeenCalledWith('test@test.com');
      expect(result.mensaje).toContain('reenviado');
    });
  });

  describe('cerrarSesion', () => {
    it('debe extraer access token desde cookie', async () => {
      const req = { cookies: { access_token: 'cookie-access' }, headers: {} };
      mockAuthService.cerrarSesion.mockResolvedValueOnce({ cerrado: true });

      const result = await controller.cerrarSesion(req, mockRes);
      expect(mockAuthService.cerrarSesion).toHaveBeenCalledWith('cookie-access', undefined);
      expect(result).toEqual({ cerrado: true });
    });

    it('debe usar Authorization header como fallback', async () => {
      const req = { headers: { authorization: 'Bearer hdr-token' }, cookies: {} };
      mockAuthService.cerrarSesion.mockResolvedValueOnce({ cerrado: true });

      await controller.cerrarSesion(req, mockRes);
      expect(mockAuthService.cerrarSesion).toHaveBeenCalledWith('hdr-token', undefined);
    });

    it('debe priorizar cookie sobre header', async () => {
      const req = {
        headers: { authorization: 'Bearer hdr-token' },
        cookies: { access_token: 'cookie-token', refresh_token: 'refresh' },
      };
      mockAuthService.cerrarSesion.mockResolvedValueOnce({ cerrado: true });

      await controller.cerrarSesion(req, mockRes);
      expect(mockAuthService.cerrarSesion).toHaveBeenCalledWith('cookie-token', 'refresh');
    });
  });

  describe('forgotPassword', () => {
    it('debe llamar al servicio con el email', async () => {
      mockAuthService.solicitarResetPassword.mockResolvedValueOnce({
        mensaje: 'Si el email está registrado, recibirás instrucciones para restablecer tu contraseña.',
      });

      const result = await controller.forgotPassword('user@test.com');
      expect(mockAuthService.solicitarResetPassword).toHaveBeenCalledWith('user@test.com');
      expect(result.mensaje).toContain('email');
    });
  });

  describe('resetPassword', () => {
    it('debe llamar al servicio con token y newPassword', async () => {
      mockAuthService.resetPassword.mockResolvedValueOnce({
        mensaje: 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.',
      });

      const result = await controller.resetPassword({ token: 'reset-tok', newPassword: 'newPass123' });
      expect(mockAuthService.resetPassword).toHaveBeenCalledWith('reset-tok', 'newPass123');
      expect(result.mensaje).toContain('restablecida');
    });
  });

  describe('MFA endpoints', () => {
    it('configurarMfa debe llamar al servicio', async () => {
      mockMfaService.configurarMfa.mockResolvedValueOnce({ uri: 'otpauth://...', base32: 'ABC' });
      const req = { user: { id: 1 } };
      const result = await controller.configurarMfa(req);
      expect(mockMfaService.configurarMfa).toHaveBeenCalledWith(1);
      expect(result.base32).toBe('ABC');
    });

    it('activarMfa debe llamar al servicio con código', async () => {
      mockMfaService.activarMfa.mockResolvedValueOnce({ activado: true });
      const req = { user: { id: 1 } };
      const result = await controller.activarMfa({ code: '123456' }, req);
      expect(mockMfaService.activarMfa).toHaveBeenCalledWith(1, '123456');
      expect(result.activado).toBe(true);
    });

    it('desactivarMfa debe llamar al servicio con password y code', async () => {
      mockMfaService.desactivarMfa.mockResolvedValueOnce({ desactivado: true });
      const req = { user: { id: 1 } };
      const body = { password: 'MyPass123', code: '123456' };
      await controller.desactivarMfa(body, req);
      expect(mockMfaService.desactivarMfa).toHaveBeenCalledWith(1, 'MyPass123', '123456');
    });
  });
});
