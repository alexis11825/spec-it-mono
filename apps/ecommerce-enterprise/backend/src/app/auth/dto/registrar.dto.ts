import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsStrongPassword } from '../../../shared/utils/strong-password';

export class RegistrarDto {
  @ApiProperty({ description: 'Nombre del usuario', example: 'María García' })
  @IsString({ message: 'El nombre debe ser texto' })
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres' })
  nombre!: string;

  @ApiProperty({ description: 'Apellido del usuario', example: 'García', required: false })
  @IsOptional()
  @IsString({ message: 'El apellido debe ser texto' })
  apellido?: string;

  @ApiProperty({ description: 'Email del usuario', example: 'maria@tienda.com' })
  @IsEmail({}, { message: 'El email no es válido' })
  email!: string;

  @ApiProperty({ description: 'Teléfono del usuario', example: '+53 5 123 4567', required: false })
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser texto' })
  telefono?: string;

  @ApiProperty({ description: 'Contraseña del usuario', example: '********' })
  @IsString({ message: 'La contraseña debe ser texto' })
  @IsStrongPassword({ message: 'La contraseña no cumple los requisitos de seguridad' })
  password!: string;
}
