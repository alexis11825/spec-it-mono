import { Response } from 'express';

const isProduction = process.env.NODE_ENV === 'production';

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'strict' | 'lax' | 'none';
  path?: string;
  domain?: string;
  maxAge?: number;
}

export const CookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'strict' : 'lax',
  path: '/',
  ...(isProduction && { domain: process.env.COOKIE_DOMAIN }),
};

const AccessTokenCookieOptions: CookieOptions = {
  ...CookieOptions,
  maxAge: 15 * 60 * 1000,
};

const RefreshTokenCookieOptions: CookieOptions = {
  ...CookieOptions,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/api/v1/auth/refresh',
};

const ClearCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'strict' : 'lax',
  path: '/',
  ...(isProduction && { domain: process.env.COOKIE_DOMAIN }),
  maxAge: 0,
};

export function generarCookieAuth(
  res: Response,
  accessToken: string,
  refreshToken: string,
): void {
  res.cookie('access_token', accessToken, AccessTokenCookieOptions);
  res.cookie('refresh_token', refreshToken, RefreshTokenCookieOptions);
}

export function limpiarCookiesAuth(res: Response): void {
  res.cookie('access_token', '', ClearCookieOptions);
  res.cookie('refresh_token', '', { ...ClearCookieOptions, path: '/api/v1/auth/refresh' });
}
