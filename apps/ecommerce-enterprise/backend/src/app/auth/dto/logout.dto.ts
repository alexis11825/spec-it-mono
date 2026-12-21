import { IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LogoutDto {
  @ApiPropertyOptional({ description: 'Refresh token a revocar (opcional)' })
  @IsOptional()
  @IsString({ message: 'El refresh_token debe ser texto' })
  @MinLength(1, { message: 'El refresh_token no puede estar vacío' })
  refresh_token?: string;
}
