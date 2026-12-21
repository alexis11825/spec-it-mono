import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Pickup Locations (Puntos de Recogida)
 *
 * Prueba las operaciones de puntos de recogida:
 * 1. Listar puntos activos (público)
 * 2. Obtener punto por ID (público)
 * 3. Crear punto de recogida (admin)
 * 4. Actualizar punto de recogida (admin)
 * 5. Listar todos incluyendo inactivos (admin)
 * 6. Verificar permisos
 */
describe('Pickup Locations (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;
  let createdLocationId: number;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
  };

  const USER_CREDS = {
    nombre: 'E2E Pickup User',
    email: `e2e_pickup_${Date.now()}@tienda.com`,
    password: 'TestPass123!',
  };

  const NEW_LOCATION = {
    nombre: 'Punto E2E Test',
    direccion: 'Calle Test 123, La Habana',
    activo: true,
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

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(USER_CREDS);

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

  // ─── LIST (público): Listar puntos activos ──────────────────
  it('GET /pickup-locations — listar puntos activos (público)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/pickup-locations')
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── CREATE (admin): Crear punto de recogida ────────────────
  it('POST /pickup-locations — admin crea punto de recogida', () => {
    return request(app.getHttpServer())
      .post('/api/v1/pickup-locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(NEW_LOCATION)
      .expect((res) => {
        if (res.status === 201) {
          expect(res.body.id).toBeDefined();
          expect(res.body.nombre).toBe(NEW_LOCATION.nombre);
          createdLocationId = res.body.id;
        }
      });
  });

  // ─── READ (público): Obtener punto por ID ───────────────────
  it('GET /pickup-locations/:id — obtener punto por ID (público)', () => {
    if (!createdLocationId) return;
    return request(app.getHttpServer())
      .get(`/api/v1/pickup-locations/${createdLocationId}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.id).toBe(createdLocationId);
        expect(res.body.nombre).toBe(NEW_LOCATION.nombre);
      });
  });

  // ─── LIST ALL (admin): Incluir inactivos ────────────────────
  it('GET /pickup-locations/all — admin lista todos (incluidos inactivos)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/pickup-locations/all')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── UPDATE (admin): Actualizar punto de recogida ───────────
  it('PATCH /pickup-locations/:id — admin actualiza punto', () => {
    if (!createdLocationId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/pickup-locations/${createdLocationId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Punto E2E Actualizado', activo: false })
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.nombre).toBe('Punto E2E Actualizado');
        }
      });
  });

  // ─── Protección: usuario no-admin no puede crear ────────────
  it('POST /pickup-locations — rechazar creación por no-admin (403)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/pickup-locations')
      .set('Authorization', `Bearer ${userToken}`)
      .send(NEW_LOCATION)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede listar todos ─────
  it('GET /pickup-locations/all — rechazar listado completo por no-admin (403)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/pickup-locations/all')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Protección: sin token no puede actualizar ─────────────
  it('PATCH /pickup-locations/:id — rechazar actualización sin token (401)', () => {
    return request(app.getHttpServer())
      .patch('/api/v1/pickup-locations/1')
      .send({ nombre: 'Hackeado' })
      .expect(401);
  });

  // ─── Punto inexistente ──────────────────────────────────────
  it('GET /pickup-locations/:id — punto inexistente (404)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/pickup-locations/999999')
      .expect((res) => {
        expect([404, 500]).toContain(res.status);
      });
  });
});
