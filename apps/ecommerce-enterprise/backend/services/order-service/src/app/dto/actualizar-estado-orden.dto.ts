import { IsEnum, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { EstadoOrden } from '@project/contracts';

export { EstadoOrden };

export class ActualizarEstadoOrdenDto {
  @ApiProperty({
    description: 'Nuevo estado de la orden',
    enum: EstadoOrden,
    example: EstadoOrden.CONFIRMED,
  })
  @IsString({ message: 'El estado debe ser texto' })
  @IsEnum(EstadoOrden, {
    message:
      'El estado debe ser uno de: draft, confirmed, pending_verification, paid, shipped, delivered, cancelled',
  })
  status!: EstadoOrden;
}
