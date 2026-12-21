import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class NotificationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() tipo!: string;
  @ApiProperty() destinatario!: string;
  @ApiProperty() asunto!: string;
  @ApiProperty() cuerpo!: string;
  @ApiProperty({ enum: ['pending', 'sent', 'failed', 'dead_lettered'] }) status!: string;
  @ApiProperty() intentos!: number;
  @ApiProperty() creadoEn!: Date;
  @ApiPropertyOptional() enviadoEn?: Date;
  @ApiPropertyOptional() error?: string;
  @ApiPropertyOptional() deadLetteredEn?: Date;
}
