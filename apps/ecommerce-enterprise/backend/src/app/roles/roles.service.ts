import { Injectable, Logger, OnModuleInit, BadRequestException, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PermissionEntity, RoleEntity } from '../auth/permission.entity';
import { User } from '../users/user.entity';

/** Permiso requerido tal como lo declara el decorador @Permission. */
export interface PermisoRequerido {
  module: string;
  action: string;
}

/** Definición de un rol del sistema y los permisos que le corresponden. */
interface RolDelSistema {
  name: string;
  displayName: string;
  description: string;
  /** Devuelve true si el permiso (módulo × acción) pertenece al rol. */
  incluye: (permiso: PermisoRequerido) => boolean;
}

/**
 * Gestión de roles y permisos granulares del panel (M8).
 *
 * Los roles se relacionan con los usuarios por NOMBRE: `users.rol` guarda el
 * `roles.name` (p. ej. 'admin', 'gestor_tienda'). Se eligió así en lugar de una
 * FK porque el JWT ya transporta `rol` y así el guard no necesitaba cambios de
 * contrato en toda la aplicación.
 *
 * `tienePermisos` es la puerta que usa RolesGuard, por lo que su resultado se
 * cachea en memoria 60 s y se invalida ante cualquier cambio de roles.
 */
@Injectable()
export class RolesService implements OnModuleInit {
  private readonly logger = new Logger(RolesService.name);
  private readonly cache = new Map<string, { permisos: Set<string>; expira: number }>();
  private static readonly CACHE_TTL_MS = 60_000;
  private static readonly CLAVE_PANEL = 'PANEL';

  /**
   * Roles del panel precargados. `admin` es el administrador total y además
   * hace bypass en RolesGuard, así que sus filas de permisos son informativas.
   */
  private static readonly ROLES_DEL_SISTEMA: RolDelSistema[] = [
    {
      name: 'admin',
      displayName: 'Administrador Total',
      description: 'Acceso completo al panel, incluida la gestión de roles y accesos.',
      incluye: () => true,
    },
    {
      name: 'gestor_tienda',
      displayName: 'Gestor de Tienda',
      description: 'Gestiona pedidos, catálogo, inventario, envíos y cupones. Sin gestión de roles.',
      incluye: (p) => {
        if (['pedidos', 'productos', 'inventario', 'envios', 'cupones'].includes(p.module)) {
          return ['ver', 'crear', 'editar', 'eliminar'].includes(p.action);
        }
        if (p.module === 'pedidos' && p.action === 'exportar') return true;
        if (p.module === 'resenas') return ['ver', 'editar', 'eliminar'].includes(p.action);
        if (['usuarios', 'auditoria'].includes(p.module)) return p.action === 'ver';
        if (p.module === 'configuracion') return ['ver', 'editar'].includes(p.action);
        if (p.module === 'conciliacion') return ['ver', 'crear', 'exportar'].includes(p.action);
        return false;
      },
    },
    {
      name: 'editor_contenido',
      displayName: 'Editor de Contenido',
      description: 'Edita el catálogo y modera reseñas. No puede eliminar productos ni pedidos.',
      incluye: (p) => {
        if (['productos', 'resenas'].includes(p.module)) {
          return ['ver', 'crear', 'editar'].includes(p.action);
        }
        if (['configuracion', 'cupones'].includes(p.module)) return p.action === 'ver';
        return false;
      },
    },
    {
      name: 'solo_lectura',
      displayName: 'Solo Lectura',
      description: 'Puede consultar todos los módulos del panel, sin modificar nada.',
      incluye: (p) => p.action === 'ver',
    },
  ];

  constructor(
    @InjectRepository(RoleEntity)
    private readonly rolRepo: Repository<RoleEntity>,
    @InjectRepository(PermissionEntity)
    private readonly permisoRepo: Repository<PermissionEntity>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  /**
   * Garantiza que los 4 roles del sistema existan con sus permisos.
   * Idempotente: si el rol ya existe no se toca (el admin pudo ajustarlo).
   */
  async onModuleInit(): Promise<void> {
    try {
      await this.garantizarRolesDelSistema();
    } catch (err: any) {
      // No tumbar el arranque del gateway por un fallo al sembrar roles.
      this.logger.error(`No se pudieron garantizar los roles del sistema: ${err.message}`);
    }
  }

  async garantizarRolesDelSistema(): Promise<void> {
    const existentes = await this.rolRepo.find();
    const faltantes = RolesService.ROLES_DEL_SISTEMA.filter(
      (def) => !existentes.some((r) => r.name === def.name),
    );
    if (faltantes.length === 0) return;

    const permisos = await this.permisoRepo.find();
    for (const def of faltantes) {
      const permisosDelRol = permisos.filter((p) =>
        def.incluye({ module: p.module, action: p.action }),
      );
      const rol = this.rolRepo.create({
        name: def.name,
        displayName: def.displayName,
        description: def.description,
        isSystem: true,
        permissions: permisosDelRol,
      });
      await this.rolRepo.save(rol);
      this.logger.log(`Rol del sistema creado: ${def.name} (${permisosDelRol.length} permisos)`);
    }
  }

  // ── Consultas ────────────────────────────────────────────────

  async listarRoles(): Promise<RoleEntity[]> {
    return this.rolRepo.find({ relations: ['permissions'], order: { id: 'ASC' } });
  }

  async listarPermisos(): Promise<PermissionEntity[]> {
    return this.permisoRepo.find({ order: { module: 'ASC', action: 'ASC' } });
  }

  async obtenerRol(id: number): Promise<RoleEntity> {
    const rol = await this.rolRepo.findOne({ where: { id }, relations: ['permissions'] });
    if (!rol) throw new NotFoundException(`Rol #${id} no encontrado`);
    return rol;
  }

  /** Nombres de rol válidos para asignar a un usuario. */
  async nombresDeRolesValidos(): Promise<string[]> {
    const roles = await this.rolRepo.find({ select: ['name'] });
    return roles.map((r) => r.name);
  }

  // ── Verificación de permisos (usada por RolesGuard) ──────────

  /**
   * Claves de permiso (`modulo:accion`) de un rol, con caché de 60 s.
   * Un rol inexistente devuelve un conjunto vacío → todo permiso se deniega.
   */
  async obtenerClavesDeRol(nombreRol: string): Promise<Set<string>> {
    const cacheado = this.cache.get(nombreRol);
    if (cacheado && cacheado.expira > Date.now()) return cacheado.permisos;

    const rol = await this.rolRepo.findOne({
      where: { name: nombreRol },
      relations: ['permissions'],
    });
    const permisos = new Set((rol?.permissions ?? []).map((p) => `${p.module}:${p.action}`));
    this.cache.set(nombreRol, { permisos, expira: Date.now() + RolesService.CACHE_TTL_MS });
    return permisos;
  }

  /** True solo si el rol posee TODOS los permisos requeridos. */
  async tienePermisos(nombreRol: string, requeridos: PermisoRequerido[]): Promise<boolean> {
    if (requeridos.length === 0) return true;
    const permisos = await this.obtenerClavesDeRol(nombreRol);
    return requeridos.every((r) => permisos.has(`${r.module}:${r.action}`));
  }

  invalidarCache(nombreRol?: string): void {
    if (nombreRol) {
      this.cache.delete(nombreRol);
      return;
    }
    this.cache.clear();
  }

  // ── Mutaciones ───────────────────────────────────────────────

  async crear(datos: {
    name: string;
    displayName: string;
    description?: string | null;
    permisos?: string[];
  }): Promise<RoleEntity> {
    const name = (datos.name ?? '').trim().toLowerCase();
    const displayName = (datos.displayName ?? '').trim();

    if (!/^[a-z][a-z0-9_]{2,49}$/.test(name)) {
      throw new BadRequestException(
        'El nombre del rol debe tener entre 3 y 50 caracteres: minúsculas, números y guion bajo',
      );
    }
    if (!displayName) {
      throw new BadRequestException('El nombre para mostrar es obligatorio');
    }
    if (RolesService.ROLES_DEL_SISTEMA.some((r) => r.name === name)) {
      throw new ConflictException(`"${name}" es un rol del sistema y no se puede recrear`);
    }

    const existente = await this.rolRepo.findOneBy({ name });
    if (existente) throw new ConflictException(`Ya existe un rol con el nombre "${name}"`);

    const rol = this.rolRepo.create({
      name,
      displayName,
      description: datos.description ?? null,
      isSystem: false,
      permissions: await this.resolverPermisos(datos.permisos),
    });
    const guardado = await this.rolRepo.save(rol);
    this.invalidarCache(name);
    return guardado;
  }

  async actualizar(
    id: number,
    datos: { displayName?: string; description?: string | null; permisos?: string[] },
  ): Promise<RoleEntity> {
    const rol = await this.obtenerRol(id);

    // Los roles del sistema son inmutables: si hace falta otra combinación de
    // permisos se crea un rol propio, así nadie se auto-bloquea el panel.
    if (rol.isSystem) {
      throw new ForbiddenException(
        `"${rol.displayName}" es un rol del sistema y no se puede modificar. Cree un rol propio.`,
      );
    }

    if (datos.displayName !== undefined) {
      const displayName = datos.displayName.trim();
      if (!displayName) throw new BadRequestException('El nombre para mostrar es obligatorio');
      rol.displayName = displayName;
    }
    if (datos.description !== undefined) rol.description = datos.description;
    if (datos.permisos !== undefined) rol.permissions = await this.resolverPermisos(datos.permisos);

    const guardado = await this.rolRepo.save(rol);
    this.invalidarCache(rol.name);
    return guardado;
  }

  async eliminar(id: number): Promise<{ eliminado: boolean }> {
    const rol = await this.obtenerRol(id);

    if (rol.isSystem) {
      throw new ForbiddenException(`"${rol.displayName}" es un rol del sistema y no se puede eliminar`);
    }

    const usuariosConElRol = await this.userRepo.count({ where: { rol: rol.name } });
    if (usuariosConElRol > 0) {
      throw new ConflictException(
        `No se puede eliminar "${rol.displayName}": ${usuariosConElRol} usuario(s) lo tienen asignado`,
      );
    }

    await this.rolRepo.remove(rol);
    this.invalidarCache(rol.name);
    return { eliminado: true };
  }

  /** Traduce claves 'modulo:accion' a entidades PermissionEntity. */
  private async resolverPermisos(claves?: string[]): Promise<PermissionEntity[]> {
    if (!claves || claves.length === 0) return [];

    const clavesLimpias = [...new Set(claves.map((c) => c.trim()).filter(Boolean))];
    const invalidas = clavesLimpias.filter((c) => !/^[a-z_]+:[a-z_]+$/.test(c));
    if (invalidas.length > 0) {
      throw new BadRequestException(`Permisos con formato inválido: ${invalidas.join(', ')}`);
    }

    const partes = clavesLimpias.map((c) => {
      const [module, action] = c.split(':');
      return { module, action };
    });

    const permisos = await this.permisoRepo.find({ where: partes });
    if (permisos.length !== partes.length) {
      const encontradas = new Set(permisos.map((p) => `${p.module}:${p.action}`));
      const desconocidas = clavesLimpias.filter((c) => !encontradas.has(c));
      throw new BadRequestException(`Permisos inexistentes: ${desconocidas.join(', ')}`);
    }
    return permisos;
  }

  /** Etiqueta usada en logs para agrupar acciones del panel. */
  static get etiquetaPanel(): string {
    return RolesService.CLAVE_PANEL;
  }
}
