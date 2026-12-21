import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CrearSnapshotDto {
  @ApiPropertyOptional({ description: 'Etiqueta descriptiva del snapshot', example: 'Cierre de noviembre' })
  @IsOptional()
  @IsString({ message: 'La etiqueta debe ser texto' })
  @MaxLength(120, { message: 'La etiqueta no puede exceder 120 caracteres' })
  etiqueta?: string;

  @ApiProperty({ description: 'Ventana del período capturado, en días', example: 30 })
  @IsInt({ message: 'Los días deben ser un entero' })
  @Min(1, { message: 'Los días deben ser al menos 1' })
  @Max(365, { message: 'Los días no pueden exceder 365' })
  dias!: number;
}
