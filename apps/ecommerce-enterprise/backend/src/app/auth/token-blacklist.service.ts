import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { RevokedToken } from './revoked-token.entity';

/**
 * Servicio que gestiona la lista negra de tokens JWT usando PostgreSQL.
 */
@Injectable()
export class TokenBlacklistService {
  private readonly logger = new Logger(TokenBlacklistService.name);

  constructor(
    @InjectRepository(RevokedToken)
    private readonly repo: Repository<RevokedToken>,
  ) {}

  /** Añade un token a la lista negra */
  async revocar(token: string, expiresAt?: Date): Promise<void> {
    const expira = expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000);
    const exists = await this.repo.findOneBy({ token });
    if (!exists) {
      await this.repo.save(this.repo.create({ token, expiresAt: expira }));
      this.logger.debug(`Token revocado: ${token.substring(0, 20)}...`);
    }
  }

  /** Verifica si un token está revocado */
  async estaRevocado(token: string): Promise<boolean> {
    const record = await this.repo.findOneBy({ token });
    if (!record) return false;
    // Si ya expiró el plazo de revocación, limpiar y considerar no revocado
    if (record.expiresAt < new Date()) {
      await this.repo.remove(record);
      return false;
    }
    return true;
  }

  /** Limpia tokens expirados de la tabla */
  async limpiarExpirados(): Promise<number> {
    const result = await this.repo.delete({
      expiresAt: LessThan(new Date()),
    });
    this.logger.log('Limpieza de blacklist completada');
    return result.affected ?? 0;
  }
}
