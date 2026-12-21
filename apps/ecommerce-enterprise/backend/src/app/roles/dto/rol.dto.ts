import { IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * DTOs de roles. El gateway no aplica ValidationPipe global, así que estos
 * decoradores documentan el contrato y la validación real vive en RolesService.
 */
export class CrearRolDto {
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  displayName!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  /** Claves de permiso en formato 'modulo:accion' (p. ej. 'productos:ver'). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permisos?: string[];
}

export class ActualizarRolDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  displayName?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permisos?: string[];
}
