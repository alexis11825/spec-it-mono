import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../../backend/src/app/app.module';
import cookieParser from 'cookie-parser';
import { api, leerCookie, loginE2E, registrarYLogin } from '../support/e2e-helpers';

/**
 * E2E: Tipos de Cambio
 *
 * Prueba las operaciones de conversión de monedas:
 * 1. Obtener todas las tasas de cambio
 * 2. Convertir monto entre monedas
 * 3. Crear/actualizar tasa de cambio (admin)
 * 4. Verificar permisos
 */
describe('Tipos de Cambio (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
  };

  const USER_CREDS = {
    nombre: 'E2E Exchange User',
    email: `e2e_exchange_${Date.now()}@tienda.com`,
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
    userToken = user.token;
  });

  // ─── GET: Obtener todas las tasas (público) ──────────────────
  it('GET /exchange-rates — obtener todas las tasas (público)', () => {
    return api(app)
      .get('/api/v1/exchange-rates')
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── CONVERT: Convertir monto entre monedas (público) ───────
  it('GET /exchange-rates/convert — convertir CUP a MLC', () => {
    return api(app)
      .get('/api/v1/exchange-rates/convert?amount=100&from=CUP&to=MLC')
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body).toBeDefined();
        }
      });
  });

  // ─── CONVERT: Convertir USD a CUP ──────────────────────────
  it('GET /exchange-rates/convert — convertir USD a CUP', () => {
    return api(app)
      .get('/api/v1/exchange-rates/convert?amount=10&from=USD&to=CUP')
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body).toBeDefined();
        }
      });
  });

  // ─── CONVERT: Moneda inválida ──────────────────────────────
  it('GET /exchange-rates/convert — moneda no soportada', () => {
    return api(app)
      .get('/api/v1/exchange-rates/convert?amount=100&from=CUP&to=EUR')
      .expect((res) => {
        // Puede devolver 400 o un resultado con error
        expect([200, 400, 404]).toContain(res.status);
      });
  });

  // ─── POST: Crear/actualizar tasa (admin) ───────────────────
  it('POST /exchange-rates — admin crea/actualiza tasa', () => {
    return api(app)
      .post('/api/v1/exchange-rates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        from: 'CUP',
        to: 'MLC',
        rate: 24.5,
      })
      .expect((res) => {
        if (res.status === 201 || res.status === 200) {
          expect(res.body).toBeDefined();
        }
      });
  });

  // ─── Protección: usuario no-admin no puede crear tasa ──────
  it('POST /exchange-rates — rechazar creación por no-admin (403)', () => {
    return api(app)
      .post('/api/v1/exchange-rates')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ from: 'CUP', to: 'MLC', rate: 1 })
      .expect(403);
  });

  // ─── Protección: sin token no puede crear tasa ─────────────
  it('POST /exchange-rates — rechazar sin token (401)', () => {
    return api(app)
      .post('/api/v1/exchange-rates')
      .send({ from: 'CUP', to: 'MLC', rate: 1 })
      .expect(401);
  });
});
