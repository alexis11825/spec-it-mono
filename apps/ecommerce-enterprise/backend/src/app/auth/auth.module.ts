import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { JwtStrategy } from './jwt.strategy';
import { UsersModule } from '../users/users.module';
import { RevokedToken } from './revoked-token.entity';
import { User } from '../users/user.entity';
import { OutboxModule } from '@project/outbox';
import { getRequiredEnv } from '../common/env.util';

@Module({
  imports: [
    UsersModule,
    TypeOrmModule.forFeature([RevokedToken, User]),
    OutboxModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: getRequiredEnv('JWT_SECRET'),
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, MfaService, TokenBlacklistService, JwtStrategy],
  exports: [AuthService, MfaService, TokenBlacklistService, JwtModule],
})
export class AuthModule {}
