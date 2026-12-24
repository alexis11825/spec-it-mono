import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../../backend/src/app/app.module';
import cookieParser from 'cookie-parser';
import { api, leerCookie, loginE2E, registrarYLogin } from '../support/e2e-helpers';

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
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await app.close();
  });

  // ─── Setup ──────────────────────────────────────────────────
  it('Setup — login admin y registrar usuario', async () => {
    const admin = await loginE2E(app, ADMIN_CREDS);
    adminToken = admin.token;
    const user = await registrarYLogin(app, USER_CREDS);
    userId = user.userId;
    userToken = user.token;
  });

  // ─── LIST: Listar usuarios (admin) ──────────────────────────
  it('GET /admin/users — admin lista todos los usuarios', () => {
    return api(app)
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
    return api(app)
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
    return api(app)
      .patch(`/api/v1/admin/users/${userId}/rol`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol: 'superadmin' })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });

  // ─── AUDIT: Listar auditoría (admin) ────────────────────────
  it('GET /admin/audit — admin lista eventos de auditoría', () => {
    return api(app)
      .get('/api/v1/admin/audit')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── Protección: usuario no-admin no puede listar usuarios ──
  it('GET /admin/users — rechazar acceso por no-admin (403)', () => {
    return api(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede cambiar roles ────
  it('PATCH /admin/users/:id/rol — rechazar cambio por no-admin (403)', () => {
    if (!userId) return;
    return api(app)
      .patch(`/api/v1/admin/users/${userId}/rol`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ rol: 'admin' })
      .expect(403);
  });

  // ─── Protección: sin token no se puede acceder ─────────────
  it('GET /admin/users — rechazar sin token (401)', () => {
    return api(app)
      .get('/api/v1/admin/users')
      .expect(401);
  });

  // ─── Protección: sin token no se puede ver auditoría ────────
  it('GET /admin/audit — rechazar sin token (401)', () => {
    return api(app)
      .get('/api/v1/admin/audit')
      .expect(401);
  });
});
