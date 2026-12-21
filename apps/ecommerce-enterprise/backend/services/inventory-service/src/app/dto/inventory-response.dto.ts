import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class InventoryResponseDto {
  @ApiProperty() id!: number;
  @ApiProperty() productId!: number;
  @ApiProperty() stockDisponible!: number;
  @ApiProperty() stockReservado!: number;
  @ApiProperty() stockMinimo!: number;
  @ApiPropertyOptional() odooSyncedAt!: Date | null;
}
