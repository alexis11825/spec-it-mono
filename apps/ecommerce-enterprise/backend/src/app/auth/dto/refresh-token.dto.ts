import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Refresh token JWT', example: 'eyJhbGciOiJIUzI1NiIs...' })
  @IsString({ message: 'El refresh_token debe ser texto' })
  @MinLength(1, { message: 'El refresh_token no puede estar vacío' })
  refresh_token!: string;
}
