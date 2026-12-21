import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FUNNEL_EVENT_TYPES } from '../funnel-event.entity';

export class RegistrarEventoFunnelDto {
  @ApiProperty({ description: 'Tipo de evento del embudo', enum: FUNNEL_EVENT_TYPES, example: 'visit' })
  @IsIn(FUNNEL_EVENT_TYPES as unknown as string[], {
    message: `El evento debe ser uno de: ${FUNNEL_EVENT_TYPES.join(', ')}`,
  })
  evento!: string;

  @ApiPropertyOptional({ description: 'Identificador básico de sesión (para deduplicar visitas)', example: 'abc123' })
  @IsOptional()
  @IsString({ message: 'El sessionId debe ser texto' })
  @MaxLength(64, { message: 'El sessionId no puede exceder 64 caracteres' })
  sessionId?: string;

  @ApiPropertyOptional({ description: 'ID del usuario autenticado, si lo hay' })
  @IsOptional()
  @IsInt({ message: 'El userId debe ser un número entero' })
  userId?: number;

  @ApiPropertyOptional({ description: 'Ruta donde ocurrió el evento', example: '/catalogo' })
  @IsOptional()
  @IsString({ message: 'El path debe ser texto' })
  @MaxLength(300, { message: 'El path no puede exceder 300 caracteres' })
  path?: string;
}