import { ApiProperty } from '@nestjs/swagger';

export class WebhookResponseDto {
  @ApiProperty({ description: 'Indica si el webhook fue recibido correctamente', example: true })
  received: boolean;
}
