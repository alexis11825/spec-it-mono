import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, IsNumber, Min, Max, MinLength } from 'class-validator';

export class CrearResenaDto {
  @ApiProperty({ description: 'ID del producto', example: 1 })
  @IsInt()
  productId: number;

  @ApiProperty({ description: 'ID del usuario', example: 2 })
  @IsInt()
  usuarioId: number;

  @ApiProperty({ description: 'Nombre del usuario', example: 'Juan Pérez' })
  @IsString()
  @MinLength(1)
  nombreUsuario: string;

  @ApiProperty({ description: 'Calificación de 1 a 5', example: 4 })
  @IsNumber()
  @Min(1)
  @Max(5)
  calificacion: number;

  @ApiProperty({ description: 'Comentario de la reseña', example: 'Excelente producto' })
  @IsString()
  @MinLength(3)
  comentario: string;
}
