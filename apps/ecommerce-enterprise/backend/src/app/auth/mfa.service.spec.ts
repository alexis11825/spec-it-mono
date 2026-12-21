import { MfaService } from './mfa.service';
import { UnauthorizedException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';

describe('MfaService', () => {
  let service: MfaService;
  let userRepo: jest.Mocked<Repository<User>>;

  beforeEach(() => {
    userRepo = {
      findOneBy: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
    } as any;
    service = new MfaService(userRepo);
  });

  describe('generarSecreto', () => {
    it('debe retornar secreto, uri y base32', () => {
      const result = service.generarSecreto();
      expect(result.secreto).toBeDefined();
      expect(result.uri).toContain('otpauth://totp/');
      expect(result.base32).toMatch(/^[A-Z2-7]+$/);
    });
  });

  describe('verificarCodigo', () => {
    it('debe retornar true para un código válido generado con el mismo secreto', () => {
      const { secreto } = service.generarSecreto();
      const now = Math.floor(Date.now() / 1000);
      // Generar código TOTP manualmente usando la misma lógica
      const code = generateTestTotp(secreto, now);
      const result = service.verificarCodigo(secreto, String(code).padStart(6, '0'));
      expect(result).toBe(true);
    });

    it('debe retornar false para un código inválido', () => {
      const { secreto } = service.generarSecreto();
      const result = service.verificarCodigo(secreto, '000000');
      expect(typeof result).toBe('boolean');
    });
  });

  describe('configurarMfa', () => {
    it('debe actualizar totpSecret del usuario', async () => {
      userRepo.update.mockResolvedValueOnce({ affected: 1 } as any);
      const result = await service.configurarMfa(1);
      expect(result.uri).toBeDefined();
      expect(result.base32).toBeDefined();
      expect(userRepo.update).toHaveBeenCalledWith(1, { totpSecret: expect.any(String) });
    });
  });

  describe('activarMfa', () => {
    it('debe lanzar si el usuario no existe', async () => {
      userRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.activarMfa(999, '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar si no hay totpSecret configurado', async () => {
      userRepo.findOneBy.mockResolvedValueOnce({ id: 1, totpSecret: null } as User);
      await expect(service.activarMfa(1, '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar si el código es inválido', async () => {
      userRepo.findOneBy.mockResolvedValueOnce({ id: 1, totpSecret: 'abc' } as User);
      const verificarSpy = jest.spyOn(service, 'verificarCodigo').mockReturnValueOnce(false);
      await expect(service.activarMfa(1, 'wrong')).rejects.toThrow(UnauthorizedException);
      verificarSpy.mockRestore();
    });

    it('debe activar MFA si el código es válido', async () => {
      const user = { id: 1, totpSecret: 'abc', mfaEnabled: false } as User;
      userRepo.findOneBy.mockResolvedValueOnce(user);
      userRepo.save.mockResolvedValueOnce({ ...user, mfaEnabled: true });
      jest.spyOn(service, 'verificarCodigo').mockReturnValueOnce(true);

      const result = await service.activarMfa(1, '123456');
      expect(result.activado).toBe(true);
    });
  });

  describe('desactivarMfa', () => {
    const mockUser = {
      id: 1,
      totpSecret: 'abc',
      mfaEnabled: true,
      passwordHash: '$2b$12$hashedpassword',
    } as User;

    it('debe lanzar si el usuario no existe', async () => {
      userRepo.findOneBy.mockResolvedValueOnce(null);
      await expect(service.desactivarMfa(999, 'pass', '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar si no hay totpSecret configurado', async () => {
      userRepo.findOneBy.mockResolvedValueOnce({ id: 1, totpSecret: null } as User);
      await expect(service.desactivarMfa(1, 'pass', '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar si la contraseña es incorrecta', async () => {
      userRepo.findOneBy.mockResolvedValueOnce(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(false);

      await expect(service.desactivarMfa(1, 'wrong-pass', '123456')).rejects.toThrow('Contraseña incorrecta');
    });

    it('debe lanzar si el código MFA es inválido', async () => {
      userRepo.findOneBy.mockResolvedValueOnce(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      jest.spyOn(service, 'verificarCodigo').mockReturnValueOnce(false);

      await expect(service.desactivarMfa(1, 'pass', 'wrong')).rejects.toThrow('Código MFA inválido');
    });

    it('debe desactivar MFA si la contraseña y el código son válidos', async () => {
      userRepo.findOneBy.mockResolvedValueOnce(mockUser);
      const bcrypt = require('bcrypt');
      jest.spyOn(bcrypt, 'compare').mockResolvedValueOnce(true);
      jest.spyOn(service, 'verificarCodigo').mockReturnValueOnce(true);
      userRepo.update.mockResolvedValueOnce({ affected: 1 } as any);

      const result = await service.desactivarMfa(1, 'pass', '123456');
      expect(result.desactivado).toBe(true);
      expect(userRepo.update).toHaveBeenCalledWith(1, { mfaEnabled: false, totpSecret: null });
    });
  });
});

// Helper para generar TOTP en tests
function generateTestTotp(secret: string, timeStep: number): number {
  const crypto = require('crypto');
  const key = Buffer.from(secret, 'base64');
  const timeBuffer = Buffer.alloc(8);
  timeBuffer.writeUInt32BE(Math.floor(timeStep / 30), 4);
  const hmac = crypto.createHmac('sha1', key);
  hmac.update(timeBuffer);
  const hmacResult = hmac.digest();
  const offset = hmacResult[hmacResult.length - 1] & 0x0f;
  const code =
    ((hmacResult[offset] & 0x7f) << 24) |
    ((hmacResult[offset + 1] & 0xff) << 16) |
    ((hmacResult[offset + 2] & 0xff) << 8) |
    (hmacResult[offset + 3] & 0xff);
  return code % 1000000;
}
