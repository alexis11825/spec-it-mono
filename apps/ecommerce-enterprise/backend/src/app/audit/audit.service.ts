import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventoAuditoriaEntity } from './evento-auditoria.entity';

/**
 * Servicio que registra eventos de auditoría para operaciones sensibles.
 *
 * Registra eventos como: login, registro, creación de órdenes,
 * pagos, cambios de estado y errores de autenticación.
 * Persiste en la tabla evento_auditoria (PostgreSQL).
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(EventoAuditoriaEntity)
    private readonly repo: Repository<EventoAuditoriaEntity>,
  ) {}

  /**
   * Registra un evento de auditoría.
   */
  async registrar(evento: Omit<EventoAuditoriaEntity, 'id'>): Promise<void> {
    const registro = this.repo.create({
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ...evento,
    });

    await this.repo.save(registro);

    // Log estructurado
    this.logger.log(
      `[AUDITORÍA] ${registro.accion} | recurso=${registro.recurso} | ` +
        `usuario=${registro.usuarioId || 'anónimo'} | ` +
        `ip=${registro.ip || 'N/A'} | resultado=${registro.resultado}` +
        (registro.detalles ? ` | detalles=${JSON.stringify(registro.detalles)}` : ''),
    );
  }

  /**
   * Busca eventos de auditoría por filtros.
   *
   * `limit` acota el resultado (default 500, tope 2000) para que la vista
   * filtrable del panel no intente traer tablas enteras.
   */
  async buscar(filtros: {
    accion?: string;
    usuarioId?: number;
    desde?: string;
    hasta?: string;
    resultado?: 'exito' | 'fallo';
    limit?: number;
  }): Promise<EventoAuditoriaEntity[]> {
    const LIMITE_DEFAULT = 500;
    const LIMITE_MAXIMO = 2000;
    const limite = Math.min(
      Math.max(filtros.limit ?? LIMITE_DEFAULT, 1),
      LIMITE_MAXIMO,
    );

    const qb = this.repo.createQueryBuilder('e');

    if (filtros.accion) qb.andWhere('e.accion = :accion', { accion: filtros.accion });
    if (filtros.usuarioId) qb.andWhere('e.usuario_id = :usuarioId', { usuarioId: filtros.usuarioId });
    if (filtros.resultado) qb.andWhere('e.resultado = :resultado', { resultado: filtros.resultado });
    if (filtros.desde) qb.andWhere('e.timestamp >= :desde', { desde: filtros.desde });
    if (filtros.hasta) qb.andWhere('e.timestamp <= :hasta', { hasta: filtros.hasta });

    return qb.orderBy('e.timestamp', 'DESC').take(limite).getMany();
  }

  /**
   * Devuelve todos los eventos (para diagnóstico).
   */
  async obtenerTodos(): Promise<EventoAuditoriaEntity[]> {
    return this.repo.find({ order: { timestamp: 'DESC' } });
  }
}
