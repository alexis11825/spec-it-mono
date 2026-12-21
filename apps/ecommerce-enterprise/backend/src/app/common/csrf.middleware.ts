import { Injectable, NestMiddleware, BadRequestException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { JsonLoggerService } from './json-logger.service';

const CSRF_COOKIE_NAME = 'csrf_token';
const CSRF_HEADER_NAME = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  private readonly securityLogger = new JsonLoggerService('SecurityAudit');

  use(req: Request, res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method)) {
      this.ensureCsrfCookie(res);
      next();
      return;
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
    const headerToken = req.headers[CSRF_HEADER_NAME];

    if (typeof cookieToken !== 'string' || !cookieToken || typeof headerToken !== 'string' || !headerToken) {
      this.securityLogger.security({ eventType: 'CSRF_REJECTED', ip: req.ip, details: { reason: 'missing_token', path: req.path } });
      throw new BadRequestException('Token CSRF requerido');
    }

    const cookieBuf = Buffer.from(cookieToken);
    const headerBuf = Buffer.from(headerToken);

    // timingSafeEqual lanza RangeError si los buffers tienen distinta longitud,
    // así que se compara primero el tamaño para responder 400 y no 500.
    if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
      this.securityLogger.security({ eventType: 'CSRF_REJECTED', ip: req.ip, details: { reason: 'invalid_token', path: req.path } });
      throw new BadRequestException('Token CSRF inválido');
    }

    next();
  }

  private ensureCsrfCookie(res: Response): void {
    const token = crypto.randomBytes(32).toString('hex');
    res.cookie(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });
  }
}
