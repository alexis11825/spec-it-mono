import { IsEmail, IsEnum, IsOptional, IsString, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CrearNotificacionDto {
  @ApiProperty({ description: 'Tipo de notificación', enum: ['email', 'push', 'sms', 'in_app'], example: 'email' })
  @IsEnum(['email', 'push', 'sms', 'in_app'])
  tipo!: 'email' | 'push' | 'sms' | 'in_app';

  @ApiProperty({ description: 'Destinatario', example: 'cliente@email.com' })
  @IsString()
  destinatario!: string;

  @ApiProperty({ description: 'Asunto', example: 'Pago confirmado' })
  @IsString()
  asunto!: string;

  @ApiProperty({ description: 'Cuerpo del mensaje' })
  @IsString()
  cuerpo!: string;

  @ApiPropertyOptional({ description: 'Clave de deduplicación' })
  @IsOptional()
  @IsString()
  dedupKey?: string;
}
