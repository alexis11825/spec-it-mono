import { Injectable, UnauthorizedException, NotFoundException, ConflictException, BadRequestException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { TokenBlacklistService } from './token-blacklist.service';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { JwtPayload } from './jwt.strategy';
import { getRequiredEnv } from '../common/env.util';
import { EventChannels } from '@project/redis';
import { OutboxService } from '@project/outbox';
import { JsonLoggerService } from '../common/json-logger.service';
import { RolesService } from '../roles/roles.service';

export interface UsuarioPayload {
  id: number;
  email: string;
  nombre: string;
  apellido?: string;
  telefono?: string;
  avatar?: string;
  rol: string;
  monedaPreferida?: string;
  idiomaPreferido?: string;
  notificacionesEmail?: boolean;
  notificacionesOrdenes?: boolean;
  direcciones?: Record<string, any>[];
  emailVerificado?: boolean;
}

export interface AuthRespuesta {
  access_token: string;
  refresh_token: string;
  usuario: UsuarioPayload;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly securityLogger = new JsonLoggerService('SecurityAudit');

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly blacklist: TokenBlacklistService,
    private readonly outbox: OutboxService,
    private readonly rolesService: RolesService,
  ) {}

  async login(dto: { email: string; password: string }): Promise<AuthRespuesta> {
    const user = await this.usersService.obtenerPorEmail(dto.email);
    if (!user) {
      this.securityLogger.security({ eventType: 'AUTH_LOGIN_FAILURE', email: dto.email });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordValida = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValida) {
      this.securityLogger.security({ eventType: 'AUTH_LOGIN_FAILURE', userId: user.id, email: dto.email });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (!user.activo) {
      throw new UnauthorizedException('Cuenta desactivada');
    }

    if (!user.emailVerificado) {
      throw new UnauthorizedException('Debes verificar tu email antes de iniciar sesión. Revisa tu bandeja de entrada.');
    }

    // PCI DSS Req. 8.3: MFA mandatory for admin accounts
    if (user.rol === 'admin' && !user.mfaEnabled) {
      this.securityLogger.security({ eventType: 'AUTH_MFA_REQUIRED', userId: user.id, email: user.email });
      throw new UnauthorizedException('MFA es obligatorio para cuentas de administrador. Activa MFA antes de iniciar sesión.');
    }

    this.securityLogger.security({ eventType: 'AUTH_LOGIN_SUCCESS', userId: user.id, email: user.email });
    return this.generarTokens(user);
  }

  private static readonly ACTIVATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

  async registrar(dto: { nombre: string; email: string; password: string; apellido?: string; telefono?: string }): Promise<{ mensaje: string; email: string }> {
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);
    const activationToken = randomUUID();
    const activationTokenExpiresAt = new Date(Date.now() + AuthService.ACTIVATION_TOKEN_TTL_MS);

    const user = await this.usersService.crear({
      nombre: dto.nombre,
      apellido: dto.apellido,
      telefono: dto.telefono,
      email: dto.email,
      passwordHash,
      rol: 'customer',
      activo: false,
      emailVerificado: false,
      activationToken,
      activationTokenExpiresAt,
    });

    await this.outbox.guardar(EventChannels.USER_REGISTERED, {
      userId: user.id,
      email: user.email,
      nombre: user.nombre,
      activationToken,
    });

    this.logger.log(`Usuario registrado: ${user.email} — pendiente verificación email`);

    return {
      mensaje: 'Cuenta creada. Revisa tu email para verificar tu cuenta.',
      email: user.email,
    };
  }

  async verificarEmail(token: string): Promise<{ mensaje: string }> {
    if (!token) throw new BadRequestException('Token de verificación requerido');

    const user = await this.usersService.obtenerPorActivationToken(token);
    if (!user) throw new BadRequestException('Token de verificación inválido o expirado');

    if (user.emailVerificado) {
      return { mensaje: 'Tu email ya fue verificado. Puedes iniciar sesión.' };
    }

    if (user.activationTokenExpiresAt && new Date() > user.activationTokenExpiresAt) {
      await this.usersService.actualizarActivationToken(user.id, null, null);
      throw new BadRequestException('El token de verificación ha expirado. Solicita uno nuevo.');
    }

    await this.usersService.actualizarVerificacion(user.id);

    this.logger.log(`Email verificado para usuario ${user.email}`);

    return { mensaje: 'Email verificado correctamente. Ya puedes iniciar sesión.' };
  }

  async reenviarVerificacion(email: string): Promise<{ mensaje: string }> {
    const user = await this.usersService.obtenerPorEmail(email);
    if (!user) throw new NotFoundException('No existe una cuenta con ese email');
    if (user.emailVerificado) throw new BadRequestException('Tu email ya fue verificado');

    const activationToken = randomUUID();
    const activationTokenExpiresAt = new Date(Date.now() + AuthService.ACTIVATION_TOKEN_TTL_MS);
    await this.usersService.actualizarActivationToken(user.id, activationToken, activationTokenExpiresAt);

    await this.outbox.guardar(EventChannels.USER_REGISTERED, {
      userId: user.id,
      email: user.email,
      nombre: user.nombre,
      activationToken,
    });

    return { mensaje: 'Se ha reenviado el email de verificación.' };
  }

  async refrescar(refreshToken: string): Promise<AuthRespuesta> {
    if (await this.blacklist.estaRevocado(refreshToken)) {
      throw new UnauthorizedException('Token de refresco revocado');
    }

    let payload!: JwtPayload;
    const refreshSecret = getRequiredEnv('JWT_REFRESH_SECRET');
    const previousRefreshSecrets = process.env.JWT_REFRESH_SECRET_PREVIOUS
      ?.split(',').map(k => k.trim()).filter(Boolean) ?? [];

    const allSecrets = [refreshSecret, ...previousRefreshSecrets];

    let verified = false;
    for (const secret of allSecrets) {
      try {
        payload = this.jwtService.verify<JwtPayload>(refreshToken, { secret });
        verified = true;
        break;
      } catch {
        continue;
      }
    }

    if (!verified) {
      throw new UnauthorizedException('Token de refresco inválido o expirado');
    }

    const user = await this.usersService.obtenerEntidadPorId(payload.sub);
    if (!user) throw new UnauthorizedException('Usuario no encontrado');

    await this.blacklist.revocar(refreshToken);

    return this.generarTokens(user);
  }

  async obtenerPerfil(userId: number): Promise<UsuarioPayload> {
    const user = await this.usersService.obtenerEntidadPorId(userId);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return this.toPayload(user);
  }

  async cerrarSesion(accessToken: string, refreshToken?: string): Promise<{ cerrado: boolean }> {
    if (accessToken) {
      await this.blacklist.revocar(accessToken);
      this.securityLogger.security({ eventType: 'AUTH_TOKEN_REVOKED', details: { tokenType: 'access' } });
    }
    if (refreshToken) {
      await this.blacklist.revocar(refreshToken);
      this.securityLogger.security({ eventType: 'AUTH_TOKEN_REVOKED', details: { tokenType: 'refresh' } });
    }
    return { cerrado: true };
  }

  private static readonly RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora

  async solicitarResetPassword(email: string): Promise<{ mensaje: string }> {
    const user = await this.usersService.obtenerPorEmail(email);
    if (!user) {
      // No revelar si el email existe por seguridad
      return { mensaje: 'Si el email está registrado, recibirás instrucciones para restablecer tu contraseña.' };
    }

    const resetToken = randomUUID();
    const resetTokenExpiresAt = new Date(Date.now() + AuthService.RESET_TOKEN_TTL_MS);
    await this.usersService.actualizarResetToken(user.id, resetToken, resetTokenExpiresAt);

    await this.outbox.guardar(EventChannels.USER_REGISTERED, {
      userId: user.id,
      email: user.email,
      nombre: user.nombre,
      resetToken,
      tipo: 'password-reset',
    });

    this.logger.log(`Solicitud de reset password para: ${user.email}`);

    return { mensaje: 'Si el email está registrado, recibirás instrucciones para restablecer tu contraseña.' };
  }

  async resetPassword(token: string, newPassword: string): Promise<{ mensaje: string }> {
    if (!token || !newPassword) {
      throw new BadRequestException('Token y nueva contraseña son requeridos');
    }

    const user = await this.usersService.obtenerPorResetToken(token);
    if (!user) {
      throw new BadRequestException('Token de recuperación inválido o expirado');
    }

    if (user.resetTokenExpiresAt && new Date() > user.resetTokenExpiresAt) {
      await this.usersService.actualizarResetToken(user.id, null, null);
      throw new BadRequestException('El token de recuperación ha expirado. Solicita uno nuevo.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.usersService.actualizarPasswordYResetToken(user.id, passwordHash);

    this.logger.log(`Contraseña restablecida para usuario ${user.email}`);

    return { mensaje: 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.' };
  }

  private static readonly INVITACION_TOKEN_TTL_MS = 72 * 60 * 60 * 1000; // 72 horas

  /**
   * Invita a un usuario al panel de administración (M8).
   *
   * La contraseña la define el propio invitado: aquí se guarda un hash de un
   * valor aleatorio (nunca utilizable) y se envía por email un enlace con el
   * token de activación. El rol debe existir en la tabla `roles`, de modo que
   * no se puedan invitar cuentas del panel con roles inexistentes.
   */
  async invitarUsuarioPanel(dto: {
    nombre: string;
    email: string;
    rol: string;
    apellido?: string;
    telefono?: string;
  }): Promise<{ mensaje: string; email: string; rol: string }> {
    const email = dto.email?.trim().toLowerCase();
    if (!email || !dto.nombre?.trim()) {
      throw new BadRequestException('Nombre y email son obligatorios');
    }

    const rolesValidos = await this.rolesService.nombresDeRolesValidos();
    if (!rolesValidos.includes(dto.rol)) {
      throw new BadRequestException(
        `Rol "${dto.rol}" no válido. Use: ${rolesValidos.join(', ')}`,
      );
    }

    const existente = await this.usersService.obtenerPorEmail(email);
    if (existente) {
      throw new ConflictException('Ya existe una cuenta con ese email');
    }

    const activationToken = randomUUID();
    const activationTokenExpiresAt = new Date(Date.now() + AuthService.INVITACION_TOKEN_TTL_MS);

    const user = await this.usersService.crear({
      nombre: dto.nombre.trim(),
      apellido: dto.apellido?.trim(),
      telefono: dto.telefono?.trim(),
      email,
      // Hash de un valor aleatorio: la cuenta no tiene contraseña utilizable
      // hasta que el invitado define la suya con el token del email.
      passwordHash: await bcrypt.hash(randomUUID(), 12),
      rol: dto.rol,
      activo: false,
      emailVerificado: false,
      activationToken,
      activationTokenExpiresAt,
    });

    await this.outbox.guardar(EventChannels.USER_INVITED, {
      userId: user.id,
      email: user.email,
      nombre: user.nombre,
      rol: user.rol,
      activationToken,
    });

    this.logger.log(`Invitación de panel enviada a ${user.email} (rol ${user.rol})`);

    return {
      mensaje: 'Invitación enviada. El usuario debe definir su contraseña desde el enlace del email.',
      email: user.email,
      rol: user.rol,
    };
  }

  /** Valida un token de invitación para que el frontend muestre el formulario. */
  async validarInvitacion(token: string): Promise<{ valido: boolean; nombre: string; email: string }> {
    const user = await this.validarTokenDeInvitacion(token);
    return { valido: true, nombre: user.nombre, email: user.email };
  }

  /**
   * Reenvía la invitación a un usuario del panel que todavía no la aceptó.
   * Se niega si la cuenta ya está activa: en ese caso debe usarse el flujo de
   * recuperación de contraseña.
   */
  async reenviarInvitacion(userId: number): Promise<{ mensaje: string; email: string }> {
    const user = await this.usersService.obtenerEntidadPorId(userId);
    if (!user) throw new NotFoundException(`Usuario #${userId} no encontrado`);
    if (user.emailVerificado && user.activo) {
      throw new BadRequestException(
        'La cuenta ya está activa. Use la recuperación de contraseña si necesita restablecerla.',
      );
    }

    const activationToken = randomUUID();
    const activationTokenExpiresAt = new Date(Date.now() + AuthService.INVITACION_TOKEN_TTL_MS);
    await this.usersService.actualizarActivationToken(user.id, activationToken, activationTokenExpiresAt);

    await this.outbox.guardar(EventChannels.USER_INVITED, {
      userId: user.id,
      email: user.email,
      nombre: user.nombre,
      rol: user.rol,
      activationToken,
    });

    this.logger.log(`Invitación reenviada a ${user.email}`);

    return { mensaje: 'Invitación reenviada correctamente.', email: user.email };
  }

  /** Acepta la invitación: el usuario define su contraseña y la cuenta se activa. */
  async aceptarInvitacion(dto: { token: string; password: string }): Promise<{ mensaje: string }> {
    if (!dto?.token || !dto?.password) {
      throw new BadRequestException('Token y contraseña son requeridos');
    }

    if (!AuthService.passwordEsFuerte(dto.password)) {
      throw new BadRequestException(
        'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula, un número y un carácter especial',
      );
    }

    const user = await this.validarTokenDeInvitacion(dto.token);
    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.usersService.actualizarPasswordYActivar(user.id, passwordHash);

    this.logger.log(`Invitación aceptada: ${user.email} definió su contraseña`);

    return { mensaje: 'Contraseña definida correctamente. Ya puedes iniciar sesión.' };
  }

  /** Devuelve el usuario dueño de un token de invitación vigente o falla. */
  private async validarTokenDeInvitacion(token: string): Promise<User> {
    if (!token) throw new BadRequestException('Token de invitación requerido');

    const user = await this.usersService.obtenerPorActivationToken(token);
    if (!user) throw new BadRequestException('Token de invitación inválido o ya utilizado');

    if (user.activationTokenExpiresAt && new Date() > user.activationTokenExpiresAt) {
      await this.usersService.actualizarActivationToken(user.id, null, null);
      throw new BadRequestException('La invitación ha expirado. Solicita una nueva al administrador.');
    }

    return user;
  }

  /** Mismas reglas que el decorador IsStrongPassword del registro. */
  private static passwordEsFuerte(password: string): boolean {
    if (password.length < 8) return false;
    if (!/[A-Z]/.test(password)) return false;
    if (!/[a-z]/.test(password)) return false;
    if (!/\d/.test(password)) return false;
    if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) return false;
    return true;
  }

  private async generarTokens(user: User): Promise<AuthRespuesta> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      rol: user.rol,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '15m',
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: getRequiredEnv('JWT_REFRESH_SECRET'),
      expiresIn: '7d',
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      usuario: this.toPayload(user),
    };
  }

  private toPayload(user: User): UsuarioPayload {
    return {
      id: user.id,
      email: user.email,
      nombre: user.nombre,
      apellido: user.apellido,
      telefono: user.telefono,
      avatar: user.avatar,
      rol: user.rol,
      monedaPreferida: user.monedaPreferida,
      idiomaPreferido: user.idiomaPreferido,
      notificacionesEmail: user.notificacionesEmail,
      notificacionesOrdenes: user.notificacionesOrdenes,
      direcciones: user.direcciones ?? undefined,
      emailVerificado: user.emailVerificado,
    };
  }
}
