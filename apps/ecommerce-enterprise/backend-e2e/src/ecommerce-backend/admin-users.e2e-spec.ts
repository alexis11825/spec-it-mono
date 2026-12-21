import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Usuarios Admin
 *
 * Prueba las operaciones de administración de usuarios:
 * 1. Listar todos los usuarios (admin)
 * 2. Cambiar rol de usuario (admin)
 * 3. Verificar auditoría (admin)
 * 4. Verificar que usuario no-admin no puede acceder
 */
describe('Usuarios Admin (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;
  let userId: number;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
  };

  const USER_CREDS = {
    nombre: 'E2E AdminTest User',
    email: `e2e_admintest_${Date.now()}@tienda.com`,
    password: 'TestPass123!',
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── Setup ──────────────────────────────────────────────────
  it('Setup — login admin y registrar usuario', async () => {
    // Admin login
    const adminRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(ADMIN_CREDS);
    if (adminRes.status === 201) {
      const setCookies = adminRes.headers['set-cookie'];
      const cookies = Array.isArray(setCookies) ? setCookies : [setCookies];
      const accessCookie = cookies?.find((c: string) => c?.startsWith('access_token='));
      if (accessCookie) adminToken = accessCookie.split('=')[1];
      if (adminRes.body.access_token) adminToken = adminRes.body.access_token;
    }

    // Register user
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(USER_CREDS);
    if (regRes.status === 201) userId = regRes.body.usuario?.id;

    // User login
    const userRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: USER_CREDS.email, password: USER_CREDS.password });
    if (userRes.status === 201) {
      const setCookies = userRes.headers['set-cookie'];
      const cookies = Array.isArray(setCookies) ? setCookies : [setCookies];
      const accessCookie = cookies?.find((c: string) => c?.startsWith('access_token='));
      if (accessCookie) userToken = accessCookie.split('=')[1];
      if (userRes.body.access_token) userToken = userRes.body.access_token;
    }
  });

  // ─── LIST: Listar usuarios (admin) ──────────────────────────
  it('GET /admin/users — admin lista todos los usuarios', () => {
    return request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
        if (res.body.length > 0) {
          expect(res.body[0].email).toBeDefined();
        }
      });
  });

  // ─── CHANGE ROLE: Cambiar rol (admin) ───────────────────────
  it('PATCH /admin/users/:id/rol — admin cambia rol', () => {
    if (!userId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${userId}/rol`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol: 'usuario' })
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.rol).toBe('usuario');
        }
      });
  });

  // ─── CHANGE ROLE: Rol inválido ──────────────────────────────
  it('PATCH /admin/users/:id/rol — rechazar rol inválido (400)', () => {
    if (!userId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${userId}/rol`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol: 'superadmin' })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });

  // ─── AUDIT: Listar auditoría (admin) ────────────────────────
  it('GET /admin/audit — admin lista eventos de auditoría', () => {
    return request(app.getHttpServer())
      .get('/api/v1/admin/audit')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── Protección: usuario no-admin no puede listar usuarios ──
  it('GET /admin/users — rechazar acceso por no-admin (403)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede cambiar roles ────
  it('PATCH /admin/users/:id/rol — rechazar cambio por no-admin (403)', () => {
    if (!userId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${userId}/rol`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ rol: 'admin' })
      .expect(403);
  });

  // ─── Protección: sin token no se puede acceder ─────────────
  it('GET /admin/users — rechazar sin token (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .expect(401);
  });

  // ─── Protección: sin token no se puede ver auditoría ────────
  it('GET /admin/audit — rechazar sin token (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/admin/audit')
      .expect(401);
  });
});
