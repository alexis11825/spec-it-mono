import { IsString, IsOptional, IsArray, IsNotEmpty, MaxLength, MinLength, ArrayNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

interface Permission {
  id?: string;
  name: string;
  description?: string;
}

export class CreateRoleDto {
  @ApiProperty({
    description: 'Nombre del rol',
    example: 'Administrador',
    type: String,
  })
  @IsString({ message: 'El nombre del rol debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre del rol no puede estar vacío' })
  @MinLength(2, { message: 'El nombre del rol debe tener al menos 2 caracteres' })
  @MaxLength(50, { message: 'El nombre del rol no debe exceder los 50 caracteres' })
  name!: string;

  @ApiProperty({
    description: 'Descripción del rol',
    example: 'Rol con todos los permisos',
    type: String,
    required: false,
  })
  @IsOptional()
  @IsString({ message: 'La descripción del rol debe ser una cadena de texto' })
  @MaxLength(200, { message: 'La descripción del rol no debe exceder los 200 caracteres' })
  description?: string;

  @ApiProperty({
    description: 'Permisos asociados al rol',
    example: [{ name: 'create_user', description: 'Permiso para crear usuarios' }],
    type: [Object],
    required: false,
  })
  @IsOptional()
  @IsArray({ message: 'Los permisos deben ser un array' })
  permissions?: Permission[];
}

export class UpdateRoleDto {
  @ApiProperty({
    description: 'Nombre del rol',
    example: 'Administrador',
    type: String,
    required: false,
  })
  @IsOptional()
  @IsString({ message: 'El nombre del rol debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre del rol no puede estar vacío' })
  @MinLength(2, { message: 'El nombre del rol debe tener al menos 2 caracteres' })
  @MaxLength(50, { message: 'El nombre del rol no debe exceder los 50 caracteres' })
  name?: string;

  @ApiProperty({
    description: 'Descripción del rol',
    example: 'Rol con todos los permisos',
    type: String,
    required: false,
  })
  @IsOptional()
  @IsString({ message: 'La descripción del rol debe ser una cadena de texto' })
  @MaxLength(200, { message: 'La descripción del rol no debe exceder los 200 caracteres' })
  description?: string;

  @ApiProperty({
    description: 'Permisos asociados al rol',
    example: ['create_user', 'delete_user'],
    type: [String],
    required: false,
  })
  @IsOptional()
  @IsArray({ message: 'Los permisos deben ser un array' })
  @ArrayNotEmpty({ message: 'La lista de permisos no puede estar vacía si se proporciona' })
  permissions?: string[];
}