import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity';
import { RolesService } from '../roles/roles.service';

/**
 * Estadísticas de órdenes válidas de un cliente (canceladas y reembolsadas
 * excluidas). `ultimaOrden` es null sólo cuando el cliente no tiene órdenes.
 */
interface EstadisticasOrdenes {
  ordenes90: number;
  ordenes365: number;
  ultimaOrden: Date | null;
  ticketPromedio: number;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly rolesService: RolesService,
  ) {}

  async obtenerPorEmail(email: string): Promise<User | null> {
    return this.userRepo.findOneBy({ email });
  }

  async obtenerPorActivationToken(token: string): Promise<User | null> {
    return this.userRepo.findOneBy({ activationToken: token });
  }

  async actualizarVerificacion(id: number): Promise<void> {
    await this.userRepo.update(id, {
      emailVerificado: true,
      activo: true,
      activationToken: null,
      activationTokenExpiresAt: null,
    });
  }

  async actualizarActivationToken(id: number, token: string | null, expiresAt: Date | null): Promise<void> {
    await this.userRepo.update(id, { activationToken: token, activationTokenExpiresAt: expiresAt });
  }

  async obtenerPorResetToken(token: string): Promise<User | null> {
    return this.userRepo.findOneBy({ resetToken: token });
  }

  async actualizarResetToken(id: number, token: string | null, expiresAt: Date | null): Promise<void> {
    await this.userRepo.update(id, { resetToken: token, resetTokenExpiresAt: expiresAt });
  }

  async actualizarPasswordYResetToken(id: number, passwordHash: string): Promise<void> {
    await this.userRepo.update(id, { passwordHash, resetToken: null, resetTokenExpiresAt: null });
  }

  /**
   * Define la contraseña de una cuenta invitada al panel y la activa en un paso
   * (M8): la cuenta nace con contraseña aleatoria inutilizable, sin verificar y
   * desactivada hasta que el invitado acepta la invitación.
   */
  async actualizarPasswordYActivar(id: number, passwordHash: string): Promise<void> {
    await this.userRepo.update(id, {
      passwordHash,
      emailVerificado: true,
      activo: true,
      activationToken: null,
      activationTokenExpiresAt: null,
    });
  }

  async obtenerEntidadPorId(id: number): Promise<User | null> {
    return this.userRepo.findOneBy({ id });
  }

  async crear(datos: Partial<User>): Promise<User> {
    const exists = await this.userRepo.findOneBy({ email: datos.email });
    if (exists) throw new ConflictException('El email ya está registrado');

    const user = this.userRepo.create(datos);
    return this.userRepo.save(user);
  }

  async obtenerPorId(id: number): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Usuario #${id} no encontrado`);
    const { passwordHash, refreshTokenHash, ...resultado } = user;
    return resultado;
  }

  async actualizar(id: number, datos: Partial<User>): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Usuario #${id} no encontrado`);

    // 'rol' está excluido a propósito: permitir editarlo aquí dejaría a
    // cualquier usuario auto-asignarse el rol admin (escalada de privilegios).
    const camposEditables = [
      'nombre', 'apellido', 'telefono', 'avatar', 'direcciones',
      'email', 'monedaPreferida', 'idiomaPreferido',
      'notificacionesEmail', 'notificacionesOrdenes',
    ] as const;

    for (const campo of camposEditables) {
      if (datos[campo] !== undefined) {
        (user as any)[campo] = datos[campo];
      }
    }

    await this.userRepo.save(user);
    const { passwordHash, refreshTokenHash, ...resultado } = user;
    return resultado;
  }

  private static readonly ROLES_VALIDOS = ['admin', 'customer', 'usuario'];

  /**
   * Roles asignables a un usuario: los del panel (tabla `roles`) más los roles
   * del storefront. Se consulta la tabla para que un rol personalizado creado
   * desde el panel sea asignable sin tocar código.
   */
  async rolesAsignables(): Promise<string[]> {
    const rolesDelPanel = await this.rolesService.nombresDeRolesValidos();
    return [...new Set([...rolesDelPanel, ...UsersService.ROLES_VALIDOS])];
  }

  async actualizarRol(id: number, rol: string): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>> {
    // Validación explícita: el gateway no aplica ValidationPipe global,
    // por lo que el @IsEnum del DTO no es suficiente garantía.
    const validos = await this.rolesAsignables();
    if (!validos.includes(rol)) {
      throw new BadRequestException(`Rol "${rol}" no válido. Use: ${validos.join(', ')}`);
    }

    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Usuario #${id} no encontrado`);

    user.rol = rol;
    await this.userRepo.save(user);
    const { passwordHash, refreshTokenHash, ...resultado } = user;
    return resultado;
  }

  async cambiarPassword(id: number, passwordActual: string, passwordNueva: string): Promise<void> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Usuario #${id} no encontrado`);

    const passwordValida = await bcrypt.compare(passwordActual, user.passwordHash);
    if (!passwordValida) throw new BadRequestException('La contraseña actual es incorrecta');

    user.passwordHash = await bcrypt.hash(passwordNueva, 10);
    await this.userRepo.save(user);
  }

  async actualizarActivo(id: number, activo: boolean): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Usuario #${id} no encontrado`);

    user.activo = activo;
    await this.userRepo.save(user);
    const { passwordHash, refreshTokenHash, ...resultado } = user;
    return resultado;
  }

  async eliminarCuenta(id: number): Promise<void> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`Usuario #${id} no encontrado`);
    await this.userRepo.remove(user);
  }

  async findAll(): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>[]> {
    const usuarios = await this.userRepo.find({ order: { createdAt: 'DESC' } });
    return usuarios.map(u => {
      const { passwordHash, refreshTokenHash, ...resultado } = u;
      return resultado;
    });
  }

  async count(): Promise<number> {
    return this.userRepo.count();
  }

  /**
   * KPIs de clientes para el dashboard: total de clientes registrados y altas
   * del mes en curso vs el mes anterior. Se excluyen las cuentas con rol
   * 'admin', porque las altas de clientes miden demanda y no plantilla.
   */
  async obtenerKpiClientes(): Promise<{ total: number; nuevosMes: number; nuevosMesAnterior: number }> {
    const ahora = new Date();
    const mesInicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const mesAnteriorInicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);

    const [total, nuevosMes, nuevosMesAnterior] = await Promise.all([
      this.userRepo.createQueryBuilder('u').where('u.rol != :admin', { admin: 'admin' }).getCount(),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.rol != :admin', { admin: 'admin' })
        .andWhere('u.createdAt >= :mesInicio', { mesInicio })
        .getCount(),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.rol != :admin', { admin: 'admin' })
        .andWhere('u.createdAt >= :mesAnteriorInicio', { mesAnteriorInicio })
        .andWhere('u.createdAt < :mesInicio', { mesInicio })
        .getCount(),
    ]);

    return { total, nuevosMes, nuevosMesAnterior };
  }

  /** Exporta los clientes registrados a CSV (compatible con Excel). */
  async exportarCsvClientes(): Promise<string> {
    const usuarios = await this.userRepo.find({ order: { createdAt: 'DESC' } });

    const esc = (v: unknown): string => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const fecha = (d: Date) => (d ? d.toISOString() : '');

    const cabecera = [
      'id', 'nombre', 'apellido', 'email', 'telefono', 'rol',
      'activo', 'email_verificado', 'moneda_preferida', 'fecha_registro',
    ].join(',');

    const filas = usuarios.map(u => [
      u.id,
      u.nombre ?? '',
      u.apellido ?? '',
      u.email ?? '',
      u.telefono ?? '',
      u.rol ?? '',
      u.activo ? 'si' : 'no',
      u.emailVerificado ? 'si' : 'no',
      u.monedaPreferida ?? '',
      fecha(u.createdAt),
    ].map(esc).join(','));

    return [cabecera, ...filas].join('\n');
  }

  // ── CRM: Segmentación y Notas ────────────────────────────────

  /**
   * Segmentos de cliente predefinidos, calculados con el historial real de
   * órdenes (se excluyen las órdenes canceladas y reembolsadas):
   * - new: registrado en los últimos 30 días y sin órdenes
   * - vip: más de 5 órdenes en el último año o ticket promedio > P80 de los
   *        clientes con órdenes
   * - active: al menos 1 orden válida en los últimos 90 días
   * - inactive: sin órdenes válidas en los últimos 90 días (incluye el rango
   *             90–180 días que las reglas originales no cubrían)
   * - churned: sin actividad desde hace más de `fechaInactividadDays`
   *            (365 por defecto), tomando como referencia la última orden o
   *            la fecha de registro si nunca compró
   *
   * Precedencia: admin > new > churned > vip > active > inactive.
   */
  private static readonly SEGMENTOS_VALIDOS = ['new', 'active', 'vip', 'inactive', 'churned'] as const;

  /**
   * Estadísticas de órdenes válidas de todos los clientes, en una sola
   * consulta agrupada por usuario.
   */
  private async obtenerEstadisticasOrdenes(userId?: number): Promise<Map<number, EstadisticasOrdenes>> {
    const params: unknown[] = [];
    let where = `status NOT IN ('cancelled', 'refunded')`;
    if (userId !== undefined) {
      params.push(userId);
      where += ` AND user_id = $${params.length}`;
    }

    const filas: any[] = await this.userRepo.query(
      `SELECT user_id AS "userId",
              (COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '90 days'))::int AS "ordenes90",
              (COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '365 days'))::int AS "ordenes365",
              MAX(created_at) AS "ultimaOrden",
              AVG(total) AS "ticketPromedio"
         FROM orders
        WHERE ${where}
        GROUP BY user_id`,
      params,
    );

    const resultado = new Map<number, EstadisticasOrdenes>();
    for (const f of filas) {
      resultado.set(Number(f.userId), {
        ordenes90: Number(f.ordenes90 ?? 0),
        ordenes365: Number(f.ordenes365 ?? 0),
        ultimaOrden: f.ultimaOrden ? new Date(f.ultimaOrden) : null,
        ticketPromedio: Number(f.ticketPromedio ?? 0),
      });
    }
    return resultado;
  }

  /**
   * P80 del ticket promedio entre los clientes con órdenes válidas.
   * Devuelve null cuando no hay ninguna orden en la base.
   */
  private async obtenerP80TicketPromedio(): Promise<number | null> {
    const filas: any[] = await this.userRepo.query(
      `SELECT percentile_cont(0.8) WITHIN GROUP (ORDER BY promedio) AS p80
         FROM (SELECT AVG(total) AS promedio
                 FROM orders
                WHERE status NOT IN ('cancelled', 'refunded')
                GROUP BY user_id) t`,
    );
    const p80 = filas?.[0]?.p80;
    return p80 === null || p80 === undefined ? null : Number(p80);
  }

  /**
   * Aplica las reglas de segmentación sobre las estadísticas de órdenes.
   * Función pura: no toca la base, facilita las pruebas unitarias.
   */
  private calcularSegmento(
    createdAt: Date,
    stats: EstadisticasOrdenes | undefined,
    p80: number | null,
    fechaInactividadDays: number,
  ): string {
    const ahora = Date.now();
    const diasDesdeRegistro = (ahora - createdAt.getTime()) / 86_400_000;

    if (!stats) {
      if (diasDesdeRegistro < 30) return 'new';
      return diasDesdeRegistro > fechaInactividadDays ? 'churned' : 'inactive';
    }

    const diasDesdeUltimaOrden = stats.ultimaOrden
      ? (ahora - stats.ultimaOrden.getTime()) / 86_400_000
      : Infinity;

    if (diasDesdeUltimaOrden > fechaInactividadDays) return 'churned';

    const superaP80 = p80 !== null && stats.ticketPromedio > p80;
    if (stats.ordenes365 > 5 || superaP80) return 'vip';

    if (stats.ordenes90 >= 1) return 'active';

    return 'inactive';
  }

  /**
   * Calcula y actualiza el segmento de un cliente a partir de su historial
   * real de órdenes. Sólo escribe si el segmento cambió. Devuelve el segmento.
   */
  async recalcularSegmento(userId: number, fechaInactividadDays = 365): Promise<string> {
    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) throw new NotFoundException(`Usuario #${userId} no encontrado`);
    if (user.rol === 'admin') return 'admin';

    const stats = (await this.obtenerEstadisticasOrdenes(userId)).get(userId);
    const p80 = stats ? await this.obtenerP80TicketPromedio() : null;
    const segmento = this.calcularSegmento(user.createdAt, stats, p80, fechaInactividadDays);

    if (user.segmento !== segmento) {
      await this.userRepo.update(userId, { segmento });
    }
    return segmento;
  }

  /**
   * Actualiza el segmento de un cliente manualmente (admin).
   */
  async actualizarSegmento(userId: number, segmento: string): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>> {
    if (!UsersService.SEGMENTOS_VALIDOS.includes(segmento as any) && segmento !== 'admin') {
      throw new BadRequestException(`Segmento inválido. Use: ${UsersService.SEGMENTOS_VALIDOS.join(', ')}`);
    }

    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) throw new NotFoundException(`Usuario #${userId} no encontrado`);

    user.segmento = segmento;
    await this.userRepo.save(user);
    const { passwordHash, refreshTokenHash, ...resultado } = user;
    return resultado;
  }

  /**
   * Añade o actualiza notas del cliente.
   */
  async actualizarNotas(userId: number, notas: string): Promise<Omit<User, 'passwordHash' | 'refreshTokenHash'>> {
    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) throw new NotFoundException(`Usuario #${userId} no encontrado`);

    user.notas = notas;
    await this.userRepo.save(user);
    const { passwordHash, refreshTokenHash, ...resultado } = user;
    return resultado;
  }

  /**
   * Lista clientes con paginación y filtros (segmento, búsqueda por email/nombre).
   */
  async listarClientesPaginados(params: {
    page: number;
    limit: number;
    segmento?: string;
    busqueda?: string;
    sortBy?: 'createdAt' | 'email' | 'nombre' | 'segmento';
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: Omit<User, 'passwordHash' | 'refreshTokenHash'>[]; total: number }> {
    const { page, limit, segmento, busqueda, sortBy = 'createdAt', sortOrder = 'DESC' } = params;

    const qb = this.userRepo.createQueryBuilder('u')
      .where('u.rol != :admin', { admin: 'admin' });

    if (segmento && UsersService.SEGMENTOS_VALIDOS.includes(segmento as any)) {
      qb.andWhere('u.segmento = :segmento', { segmento });
    }

    if (busqueda) {
      qb.andWhere('(u.email ILIKE :busqueda OR u.nombre ILIKE :busqueda OR u.apellido ILIKE :busqueda)', {
        busqueda: `%${busqueda}%`,
      });
    }

    const [data, total] = await qb
      .orderBy(`u.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: data.map(u => {
        const { passwordHash, refreshTokenHash, ...rest } = u as any;
        return rest;
      }),
      total,
    };
  }

  /**
   * Recalcula el segmento de todos los clientes no-admin con las reglas
   * reales de órdenes, sobrescribiendo los valores antiguos y los puestos a
   * mano. Sólo actualiza los clientes cuyo segmento cambió.
   */
  async recalcularTodosSegmentos(fechaInactividadDays = 365): Promise<string[]> {
    const usuarios = await this.userRepo
      .createQueryBuilder('u')
      .where('u.rol != :admin', { admin: 'admin' })
      .getMany();

    const [estadisticas, p80] = await Promise.all([
      this.obtenerEstadisticasOrdenes(),
      this.obtenerP80TicketPromedio(),
    ]);

    return Promise.all(
      usuarios.map(async u => {
        const segmento = this.calcularSegmento(u.createdAt, estadisticas.get(u.id), p80, fechaInactividadDays);
        if (u.segmento !== segmento) {
          await this.userRepo.update(u.id, { segmento });
        }
        return segmento;
      }),
    );
  }

  /**
   * Exporta clientes a CSV con columnas CRM (segmento, notas).
   */
  async exportarCsvClientesCrm(): Promise<string> {
    const usuarios = await this.userRepo.find({
      where: { rol: 'usuario' as any }, // Filtrar solo clientes (no admins)
      order: { createdAt: 'DESC' },
    });

    const esc = (v: unknown): string => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const fecha = (d: Date) => (d ? d.toISOString() : '');

    const cabecera = [
      'id', 'nombre', 'apellido', 'email', 'telefono', 'rol',
      'activo', 'email_verificado', 'moneda_preferida', 'fecha_registro',
      'segmento', 'notas',
    ].join(',');

    const filas = usuarios.map(u => [
      u.id,
      u.nombre ?? '',
      u.apellido ?? '',
      u.email ?? '',
      u.telefono ?? '',
      u.rol ?? '',
      u.activo ? 'si' : 'no',
      u.emailVerificado ? 'si' : 'no',
      u.monedaPreferida ?? '',
      fecha(u.createdAt),
      u.segmento ?? '',
      u.notas ?? '',
    ].map(esc).join(','));

    return [cabecera, ...filas].join('\n');
  }
}

