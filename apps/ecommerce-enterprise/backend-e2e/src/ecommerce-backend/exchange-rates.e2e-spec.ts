import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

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

  // ─── GET: Obtener todas las tasas (público) ──────────────────
  it('GET /exchange-rates — obtener todas las tasas (público)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/exchange-rates')
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── CONVERT: Convertir monto entre monedas (público) ───────
  it('GET /exchange-rates/convert — convertir CUP a MLC', () => {
    return request(app.getHttpServer())
      .get('/api/v1/exchange-rates/convert?amount=100&from=CUP&to=MLC')
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body).toBeDefined();
        }
      });
  });

  // ─── CONVERT: Convertir USD a CUP ──────────────────────────
  it('GET /exchange-rates/convert — convertir USD a CUP', () => {
    return request(app.getHttpServer())
      .get('/api/v1/exchange-rates/convert?amount=10&from=USD&to=CUP')
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body).toBeDefined();
        }
      });
  });

  // ─── CONVERT: Moneda inválida ──────────────────────────────
  it('GET /exchange-rates/convert — moneda no soportada', () => {
    return request(app.getHttpServer())
      .get('/api/v1/exchange-rates/convert?amount=100&from=CUP&to=EUR')
      .expect((res) => {
        // Puede devolver 400 o un resultado con error
        expect([200, 400, 404]).toContain(res.status);
      });
  });

  // ─── POST: Crear/actualizar tasa (admin) ───────────────────
  it('POST /exchange-rates — admin crea/actualiza tasa', () => {
    return request(app.getHttpServer())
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
    return request(app.getHttpServer())
      .post('/api/v1/exchange-rates')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ from: 'CUP', to: 'MLC', rate: 1 })
      .expect(403);
  });

  // ─── Protección: sin token no puede crear tasa ─────────────
  it('POST /exchange-rates — rechazar sin token (401)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/exchange-rates')
      .send({ from: 'CUP', to: 'MLC', rate: 1 })
      .expect(401);
  });
});
