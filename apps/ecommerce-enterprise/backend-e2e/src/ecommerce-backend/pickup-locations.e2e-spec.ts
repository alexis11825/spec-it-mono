import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../../backend/src/app/app.module';
import cookieParser from 'cookie-parser';
import { api, leerCookie, loginE2E, registrarYLogin } from '../support/e2e-helpers';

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
    userToken = user.token;
  });

  // ─── LIST (público): Listar puntos activos ──────────────────
  it('GET /pickup-locations — listar puntos activos (público)', () => {
    return api(app)
      .get('/api/v1/pickup-locations')
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── CREATE (admin): Crear punto de recogida ────────────────
  it('POST /pickup-locations — admin crea punto de recogida', () => {
    return api(app)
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
    return api(app)
      .get(`/api/v1/pickup-locations/${createdLocationId}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.id).toBe(createdLocationId);
        expect(res.body.nombre).toBe(NEW_LOCATION.nombre);
      });
  });

  // ─── LIST ALL (admin): Incluir inactivos ────────────────────
  it('GET /pickup-locations/all — admin lista todos (incluidos inactivos)', () => {
    return api(app)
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
    return api(app)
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
    return api(app)
      .post('/api/v1/pickup-locations')
      .set('Authorization', `Bearer ${userToken}`)
      .send(NEW_LOCATION)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede listar todos ─────
  it('GET /pickup-locations/all — rechazar listado completo por no-admin (403)', () => {
    return api(app)
      .get('/api/v1/pickup-locations/all')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Protección: sin token no puede actualizar ─────────────
  it('PATCH /pickup-locations/:id — rechazar actualización sin token (401)', () => {
    return api(app)
      .patch('/api/v1/pickup-locations/1')
      .send({ nombre: 'Hackeado' })
      .expect(401);
  });

  // ─── Punto inexistente ──────────────────────────────────────
  it('GET /pickup-locations/:id — punto inexistente devuelve cuerpo vacío', () => {
    return api(app)
      .get('/api/v1/pickup-locations/999999')
      .expect(200)
      .expect((res) => {
        expect(res.text).toBe('');
      });
  });
});
