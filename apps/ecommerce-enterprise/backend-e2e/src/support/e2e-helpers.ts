import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { UsersService } from '../../../backend/src/app/users/users.service';

const CSRF_TOKEN = 'e2e-csrf-token';

/** Valor de una cookie de la respuesta, o null si no viene. */
export function leerCookie(
  res: { headers: Record<string, unknown> },
  nombre: string,
): string | null {
  const raw = res.headers['set-cookie'];
  const cookies: string[] = Array.isArray(raw) ? (raw as string[]) : raw ? [String(raw)] : [];
  const cookie = cookies.find((c) => c.startsWith(`${nombre}=`));
  if (!cookie) return null;
  return decodeURIComponent(cookie.split(';')[0].slice(nombre.length + 1));
}

/**
 * Cliente supertest para pruebas e2e del gateway.
 *
 * El gateway exige CSRF en toda petición mutante y compara la cookie con la
 * cabecera; aquí se envía el mismo valor en ambas. La app de prueba debe
 * registrar `cookieParser()` para que el middleware lea la cookie.
 */
export function api(app: INestApplication) {
  const server = app.getHttpServer();
  const conCsrf = (req: request.Test): request.Test =>
    req.set('Cookie', `csrf_token=${CSRF_TOKEN}`).set('x-csrf-token', CSRF_TOKEN);

  return {
    get: (url: string) => request(server).get(url),
    post: (url: string) => conCsrf(request(server).post(url)),
    patch: (url: string) => conCsrf(request(server).patch(url)),
    put: (url: string) => conCsrf(request(server).put(url)),
    delete: (url: string) => conCsrf(request(server).delete(url)),
  };
}

/** Inicia sesión y devuelve el access token de la cookie. */
export async function loginE2E(
  app: INestApplication,
  creds: { email: string; password: string },
): Promise<{ token: string; res: request.Response }> {
  const res = await api(app).post('/api/v1/auth/login').send(creds);
  if (res.status !== 201) {
    throw new Error(`Login e2e falló para ${creds.email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  const token = leerCookie(res, 'access_token') ?? '';
  if (!token) throw new Error(`Login e2e sin cookie access_token para ${creds.email}`);
  return { token, res };
}

/**
 * Registra un usuario (si no existe), lo verifica para que pueda iniciar sesión
 * y devuelve su id y token.
 */
export async function registrarYLogin(
  app: INestApplication,
  user: { nombre: string; email: string; password: string },
): Promise<{ userId: number; token: string; loginRes: request.Response }> {
  const reg = await api(app).post('/api/v1/auth/register').send(user);
  if (reg.status !== 201 && reg.status !== 409) {
    throw new Error(`Registro e2e falló para ${user.email}: ${reg.status} ${JSON.stringify(reg.body)}`);
  }

  const usersService = app.get(UsersService);
  const usuario = await usersService.obtenerPorEmail(user.email);
  if (!usuario) throw new Error(`Usuario e2e no encontrado tras registro: ${user.email}`);
  if (!usuario.activo || !usuario.emailVerificado) {
    await usersService.actualizarVerificacion(usuario.id);
  }

  const { token, res } = await loginE2E(app, { email: user.email, password: user.password });
  return { userId: usuario.id, token, loginRes: res };
}
