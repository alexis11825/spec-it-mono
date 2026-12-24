import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../../backend/src/app/app.module';
import { UsersService } from '../../../backend/src/app/users/users.service';

/**
 * E2E: escalada de privilegios en el perfil propio.
 *
 * Un usuario con rol `customer` no puede elevarse enviando `rol` en
 * `PATCH /api/v1/users/:id`: la respuesta es 403 y el rol en base de datos no
 * cambia. El rol solo se gestiona en `PATCH /admin/users/:id/rol`.
 *
 * El gateway exige CSRF en toda petición mutante y regenera el token en cada
 * respuesta segura, así que se pide un GET antes de cada mutación y se reenvía
 * la cookie a mano. Hay una pausa entre peticiones porque el rate limit global
 * es de 3 req/s por IP.
 */

/** Valor de una cookie de la respuesta, o null si no viene. */
function leerCookie(res: { headers: Record<string, unknown> }, nombre: string): string | null {
  const raw = res.headers['set-cookie'];
  const cookies: string[] = Array.isArray(raw) ? (raw as string[]) : raw ? [String(raw)] : [];
  const cookie = cookies.find((c) => c.startsWith(`${nombre}=`));
  if (!cookie) return null;
  return decodeURIComponent(cookie.split(';')[0].slice(nombre.length + 1));
}

const pausa = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Usuarios — rol inmutable (e2e)', () => {
  let app: INestApplication;
  let usersService: UsersService;
  let userToken: string;
  let userId: number;

  const email = `e2e_rol_${Date.now()}@tienda.com`;
  const password = 'TestPass123!';

  const servidor = () => app.getHttpServer();

  /** GET inocuo que emite una cookie CSRF nueva. */
  async function csrf(): Promise<string> {
    const token = leerCookie(await request(servidor()).get('/api/v1/health'), 'csrf_token');
    if (!token) throw new Error('La respuesta no incluía la cookie csrf_token');
    return token;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    // main.ts monta cookie-parser; sin él el CsrfMiddleware no ve la cookie.
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    usersService = app.get(UsersService);
  });

  afterAll(async () => {
    if (userId) {
      await usersService.eliminarCuenta(userId).catch(() => undefined);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    await app.close();
  });

  it('Setup — registra, verifica y autentica a un cliente', async () => {
    const tokenRegistro = await csrf();
    await request(servidor())
      .post('/api/v1/auth/register')
      .set('Cookie', `csrf_token=${tokenRegistro}`)
      .set('x-csrf-token', tokenRegistro)
      .send({ nombre: 'E2E Rol User', email, password })
      .expect(201);

    const usuario = await usersService.obtenerPorEmail(email);
    expect(usuario).toBeTruthy();
    userId = usuario!.id;
    await usersService.actualizarVerificacion(userId);

    await pausa();
    const tokenLogin = await csrf();
    const login = await request(servidor())
      .post('/api/v1/auth/login')
      .set('Cookie', `csrf_token=${tokenLogin}`)
      .set('x-csrf-token', tokenLogin)
      .send({ email, password })
      .expect(201);

    userToken = leerCookie(login, 'access_token') ?? '';
    expect(userToken).not.toBe('');
    expect(login.body.usuario.rol).toBe('customer');
  });

  it('PATCH /users/:id con rol responde 403', async () => {
    await pausa();
    const token = await csrf();
    await request(servidor())
      .patch(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Cookie', `csrf_token=${token}`)
      .set('x-csrf-token', token)
      .send({ rol: 'admin' })
      .expect(403);
  });

  it('PATCH /users/:id con rol mezclado con campos legítimos responde 403', async () => {
    await pausa();
    const token = await csrf();
    await request(servidor())
      .patch(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Cookie', `csrf_token=${token}`)
      .set('x-csrf-token', token)
      .send({ nombre: 'Casi Admin', rol: 'admin' })
      .expect(403);
  });

  it('el rol del usuario sigue siendo customer después del intento', async () => {
    await pausa();
    const res = await request(servidor())
      .get(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(res.body.rol).toBe('customer');
  });

  it('un PATCH sin rol sigue funcionando con normalidad', async () => {
    await pausa();
    const token = await csrf();
    const res = await request(servidor())
      .patch(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .set('Cookie', `csrf_token=${token}`)
      .set('x-csrf-token', token)
      .send({ nombre: 'Nombre Actualizado' })
      .expect(200);

    expect(res.body.nombre).toBe('Nombre Actualizado');
    expect(res.body.rol).toBe('customer');
  });

  it('sin token el intento se rechaza como 401 (auth antes que rol)', async () => {
    await pausa();
    const token = await csrf();
    await request(servidor())
      .patch(`/api/v1/users/${userId}`)
      .set('Cookie', `csrf_token=${token}`)
      .set('x-csrf-token', token)
      .send({ rol: 'admin' })
      .expect(401);
  });
});
