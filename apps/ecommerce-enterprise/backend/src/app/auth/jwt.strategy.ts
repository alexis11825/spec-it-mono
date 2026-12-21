import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { UsersService } from '../users/users.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { getRequiredEnv } from '../common/env.util';

export interface JwtPayload {
  sub: number;
  email: string;
  rol: string;
}

function extractTokenFromCookieOrHeader(req: Request): string | null {
  if (req.cookies?.access_token) return req.cookies.access_token;
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

/**
 * Supports JWT key rotation without downtime.
 * JWT_SECRET: current active key (primary).
 * JWT_SECRET_PREVIOUS: comma-separated list of previously active keys (for grace period during rotation).
 *
 * Rotation procedure:
 * 1. Set JWT_SECRET_PREVIOUS=<old JWT_SECRET>
 * 2. Set JWT_SECRET=<new key>
 * 3. Restart services. Tokens signed with the old key will still validate during the grace period.
 * 4. After all old tokens expire (15 min for access, 7d for refresh), remove JWT_SECRET_PREVIOUS.
 */
function resolveJwtSecrets(): string {
  // passport-jwt secretOrKey only accepts a single string.
  // For multi-key rotation, use secretOrKeyProvider instead.
  return getRequiredEnv('JWT_SECRET');
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly previousSecrets: string[];

  constructor(
    private readonly usersService: UsersService,
    private readonly blacklist: TokenBlacklistService,
  ) {
    super({
      jwtFromRequest: extractTokenFromCookieOrHeader,
      ignoreExpiration: false,
      secretOrKeyProvider: (request: any, rawJwtToken: string, done: (err: any, secret?: string) => void) => {
        // Try current secret first, then previous secrets for rotation grace period
        const currentSecret = getRequiredEnv('JWT_SECRET');
        const previous = process.env.JWT_SECRET_PREVIOUS?.split(',').map(k => k.trim()).filter(Boolean) ?? [];
        const allSecrets = [currentSecret, ...previous];

        const jwt = require('jsonwebtoken');
        for (const secret of allSecrets) {
          try {
            jwt.verify(rawJwtToken, secret);
            return done(null, secret);
          } catch {
            continue;
          }
        }
        done(null, undefined);
      },
      passReqToCallback: true,
    });
    this.previousSecrets = process.env.JWT_SECRET_PREVIOUS?.split(',').map(k => k.trim()).filter(Boolean) ?? [];
  }

  async validate(req: any, payload: JwtPayload) {
    if (!payload.sub || !Number.isInteger(payload.sub) || payload.sub <= 0) {
      throw new UnauthorizedException('Token inválido: sub no es un entero válido');
    }

    const token = req.cookies?.access_token
      || (req.headers?.authorization?.replace('Bearer ', '') ?? '');

    if (token && (await this.blacklist.estaRevocado(token))) {
      throw new UnauthorizedException('Token revocado');
    }

    const user = await this.usersService.obtenerEntidadPorId(payload.sub);
    if (!user || !user.activo) {
      throw new UnauthorizedException('Usuario no válido');
    }

    return { id: payload.sub, email: payload.email, rol: payload.rol };
  }
}
