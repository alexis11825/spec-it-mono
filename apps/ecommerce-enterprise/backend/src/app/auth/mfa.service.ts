import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { User } from '../users/user.entity';

const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer: Buffer): string {
  let bits = '';
  for (const byte of buffer) {
    bits += byte.toString(2).padStart(8, '0');
  }
  let result = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    result += BASE32_CHARS[parseInt(bits.substring(i, i + 5), 2)];
  }
  return result;
}

function generateTotp(secret: string, timeStep: number): number {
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

@Injectable()
export class MfaService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  generarSecreto(): { secreto: string; uri: string; base32: string } {
    const secret = crypto.randomBytes(20);
    const base32Secret = base32Encode(secret);

    const uri = `otpauth://totp/EcommerceEnterprise:admin?secret=${base32Secret}&issuer=EcommerceEnterprise`;

    return {
      secreto: secret.toString('base64'),
      uri,
      base32: base32Secret,
    };
  }

  verificarCodigo(totpSecret: string, code: string): boolean {
    const now = Math.floor(Date.now() / 1000);

    const codes = [now, now - 30, now + 30];
    for (const t of codes) {
      const generated = generateTotp(totpSecret, t);
      if (crypto.timingSafeEqual(
        Buffer.from(String(generated).padStart(6, '0')),
        Buffer.from(String(code).padStart(6, '0')),
      )) {
        return true;
      }
    }
    return false;
  }

  async activarMfa(userId: number, code: string): Promise<{ activado: boolean }> {
    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) throw new UnauthorizedException('Usuario no encontrado');
    if (!user.totpSecret) throw new UnauthorizedException('Debe configurar MFA primero');

    if (!this.verificarCodigo(user.totpSecret, code)) {
      throw new UnauthorizedException('Código MFA inválido');
    }

    user.mfaEnabled = true;
    await this.userRepo.save(user);
    return { activado: true };
  }

  async configurarMfa(userId: number): Promise<{ uri: string; base32: string }> {
    const { secreto, uri, base32 } = this.generarSecreto();
    await this.userRepo.update(userId, { totpSecret: secreto });
    return { uri, base32 };
  }

  async desactivarMfa(userId: number, password: string, code: string): Promise<{ desactivado: boolean }> {
    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) throw new UnauthorizedException('Usuario no encontrado');
    if (!user.totpSecret) throw new UnauthorizedException('MFA no configurado');

    const passwordValida = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValida) throw new UnauthorizedException('Contraseña incorrecta');

    if (!this.verificarCodigo(user.totpSecret, code)) {
      throw new UnauthorizedException('Código MFA inválido');
    }

    await this.userRepo.update(userId, { mfaEnabled: false, totpSecret: null });
    return { desactivado: true };
  }
}
