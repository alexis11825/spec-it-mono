import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';

@Injectable()
export class SecurityHeadersMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.locals.cspNonce = nonce;

    const isProduction = process.env.NODE_ENV === 'production';
    const corsOrigins = process.env.CORS_ORIGINS?.split(',').filter(Boolean) || [];
    const connectSources = [
      "'self'",
      'https://sandbox-api.enzona.io',
      'https://api.enzona.io',
      ...(isProduction ? corsOrigins : ['http://localhost:*']),
    ];

    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; " +
        `script-src 'self' 'nonce-${nonce}'; ` +
        `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com; ` +
        "font-src 'self' https://fonts.gstatic.com; " +
        "img-src 'self' https:; " +
        `connect-src ${connectSources.join(' ')}; ` +
        "frame-ancestors 'none';",
    );

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }

    next();
  }
}
