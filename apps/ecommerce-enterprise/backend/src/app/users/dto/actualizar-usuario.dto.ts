import { IsOptional, IsString, IsEnum, IsInt, MinLength, IsArray, IsBoolean, ValidateNested, IsEmail, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsStrongPassword } from '../../../shared/utils/strong-password';

export enum RolUsuario {
  ADMIN = 'admin',
  CUSTOMER = 'customer',
  USUARIO = 'usuario',
}

export class DireccionDto {
  @IsOptional() @IsString() alias?: string;
  @IsString() calle: string;
  @IsOptional() @IsString() numero?: string;
  @IsOptional() @IsString() entreCalles?: string;
  @IsOptional() @IsString() municipio?: string;
  @IsOptional() @IsString() ciudad?: string;
  @IsString() provincia: string;
  @IsOptional() @IsString() codigoPostal?: string;
  @IsOptional() @IsString() pais?: string;
  @IsOptional() @IsString() nombreDestinatario?: string;
  @IsOptional() @IsString() telefono?: string;
  @IsOptional()
  @IsString()
  @Matches(/^\d{11}$/, { message: 'El carnet de identidad debe tener exactamente 11 dígitos numéricos' })
  carnetIdentidad?: string;
}

export class ActualizarUsuarioDto {
  @ApiPropertyOptional({ description: 'Nombre del usuario' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  nombre?: string;

  @ApiPropertyOptional({ description: 'Apellido del usuario' })
  @IsOptional()
  @IsString()
  apellido?: string;

  @ApiPropertyOptional({ description: 'Teléfono del usuario' })
  @IsOptional()
  @IsString()
  telefono?: string;

  @ApiPropertyOptional({ description: 'URL del avatar' })
  @IsOptional()
  @IsString()
  avatar?: string;

  @ApiPropertyOptional({ description: 'Direcciones guardadas' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DireccionDto)
  direcciones?: DireccionDto[];

  @ApiPropertyOptional({ description: 'Email del usuario' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'Moneda preferida (CUP/MLC/USD)' })
  @IsOptional()
  @IsString()
  monedaPreferida?: string;

  @ApiPropertyOptional({ description: 'Idioma preferido' })
  @IsOptional()
  @IsString()
  idiomaPreferido?: string;

  @ApiPropertyOptional({ description: 'Notificaciones por email' })
  @IsOptional()
  @IsBoolean()
  notificacionesEmail?: boolean;

  @ApiPropertyOptional({ description: 'Notificaciones de órdenes' })
  @IsOptional()
  @IsBoolean()
  notificacionesOrdenes?: boolean;
}

// El rol NUNCA es editable por el propio usuario: se gestiona solo vía
// endpoint de administración (PATCH /admin/users/:id/rol).
// Si `rol` llega en el body, RolInmutableGuard responde 403 antes de que el
// ValidationPipe global lo descarte como campo desconocido (400).
// Se aceptan tanto los roles del panel (tabla `roles`: admin, gestor_tienda,
// editor_contenido, solo_lectura, …) como los del storefront (customer, usuario);
// la validación real vive en UsersService.
// Nombre distinto a ActualizarRolDto de roles/dto: dos clases con el mismo
// nombre y esquemas distintos rompen la generación del documento Swagger.
export class CambiarRolUsuarioDto {
  @ApiPropertyOptional({ description: 'Nuevo rol del usuario' })
  @IsString()
  rol!: string;
}

// Invitación de un usuario al panel: la contraseña la define el invitado.
export class InvitarUsuarioDto {
  @ApiPropertyOptional({ description: 'Nombre del invitado' })
  @IsString()
  @MinLength(2)
  nombre!: string;

  @ApiPropertyOptional({ description: 'Email del invitado' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ description: 'Rol del panel a asignar (tabla roles)' })
  @IsString()
  rol!: string;

  @ApiPropertyOptional({ description: 'Apellido del invitado' })
  @IsOptional()
  @IsString()
  apellido?: string;

  @ApiPropertyOptional({ description: 'Teléfono del invitado' })
  @IsOptional()
  @IsString()
  telefono?: string;
}

// Solo admin: activar o desactivar una cuenta (bloquea el acceso sin borrarla).
export class ActualizarActivoDto {
  @ApiPropertyOptional({ description: 'Estado activo de la cuenta' })
  @IsBoolean()
  activo!: boolean;
}

export enum SegmentoCliente {
  NEW = 'new',
  ACTIVE = 'active',
  VIP = 'vip',
  INACTIVE = 'inactive',
  CHURNED = 'churned',
}

export class SegmentoCrmDto {
  @ApiPropertyOptional({ description: 'Segmento del cliente' })
  @IsEnum(SegmentoCliente)
  segmento!: SegmentoCliente;
}

// Fecha límite de inactividad para el segmento 'inactive'.
export class FechaInactividadDto {
  @ApiPropertyOptional({ description: 'Fecha límite de inactividad' })
  @IsString()
  fecha?: string;
}

export class RecalcularSegmentoDto {
  @ApiPropertyOptional({ description: 'Días de inactividad para el segmento churned (default: 365)' })
  @IsOptional()
  @IsInt()
  fechaInactividadDays?: number;
}

export class CambiarPasswordDto {
  @ApiPropertyOptional({ description: 'Contraseña actual' })
  @IsString()
  @MinLength(6)
  passwordActual: string;

  @ApiPropertyOptional({ description: 'Nueva contraseña' })
  @IsString()
  @IsStrongPassword({ message: 'La nueva contraseña no cumple los requisitos de seguridad' })
  passwordNueva: string;
}
