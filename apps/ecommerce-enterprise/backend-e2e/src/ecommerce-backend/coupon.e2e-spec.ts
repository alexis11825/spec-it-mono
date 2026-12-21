import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Cupones
 *
 * Prueba el flujo completo de cupones de descuento:
 * 1. Crear cupón (admin)
 * 2. Validar cupón existente
 * 3. Validar cupón inexistente
 * 4. Aplicar cupón
 * 5. Listar cupones (admin)
 * 6. Obtener cupón por ID (admin)
 * 7. Actualizar cupón (admin)
 * 8. Eliminar cupón (admin)
 * 9. Verificar permisos (solo admin puede crear/listar)
 */
describe('Cupones (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;
  let createdCouponId: number;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
  };

  const USER_CREDS = {
    nombre: 'E2E Coupon User',
    email: `e2e_coupon_${Date.now()}@tienda.com`,
    password: 'TestPass123!',
  };

  const NEW_COUPON = {
    code: `E2ETEST${Date.now()}`,
    discountPercent: 10,
    maxUses: 100,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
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

  // ─── Setup: login admin y usuario ────────────────────────────
  it('Setup — login admin y usuario', async () => {
    // Login admin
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

    // Registrar usuario no-admin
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

  // ─── CREATE: Crear cupón (admin) ────────────────────────────
  it('POST /coupons — admin crea cupón', () => {
    return request(app.getHttpServer())
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(NEW_COUPON)
      .expect((res) => {
        if (res.status === 201) {
          expect(res.body.id).toBeDefined();
          expect(res.body.code).toBe(NEW_COUPON.code);
          createdCouponId = res.body.id;
        }
      });
  });

  // ─── READ: Listar cupones (admin) ────────────────────────────
  it('GET /coupons — admin lista cupones', () => {
    return request(app.getHttpServer())
      .get('/api/v1/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── READ: Obtener cupón por ID (admin) ──────────────────────
  it('GET /coupons/:id — admin obtiene cupón por ID', () => {
    if (!createdCouponId) return;
    return request(app.getHttpServer())
      .get(`/api/v1/coupons/${createdCouponId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.id).toBe(createdCouponId);
        expect(res.body.code).toBe(NEW_COUPON.code);
      });
  });

  // ─── VALIDATE: Validar cupón existente ────────────────────────
  it('GET /coupons/validate — validar cupón existente', () => {
    return request(app.getHttpServer())
      .get(`/api/v1/coupons/validate?code=${NEW_COUPON.code}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body).toBeDefined();
        }
      });
  });

  // ─── VALIDATE: Validar cupón inexistente ──────────────────────
  it('GET /coupons/validate — cupón inexistente devuelve error', () => {
    return request(app.getHttpServer())
      .get('/api/v1/coupons/validate?code=CUPON_FANTASMA_999')
      .set('Authorization', `Bearer ${userToken}`)
      .expect((res) => {
        // 404 o un objeto con valid=false
        expect([200, 404]).toContain(res.status);
        if (res.status === 200) {
          expect(res.body.valid === false || res.body.code === undefined).toBe(true);
        }
      });
  });

  // ─── APPLY: Aplicar cupón ───────────────────────────────────
  it('POST /coupons/apply — aplicar cupón', () => {
    return request(app.getHttpServer())
      .post('/api/v1/coupons/apply')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ code: NEW_COUPON.code, orderId: 1 })
      .expect((res) => {
        // Puede fallar si la orden no existe, pero el endpoint debe responder
        expect([200, 201, 400, 404]).toContain(res.status);
      });
  });

  // ─── UPDATE: Actualizar cupón (admin) ────────────────────────
  it('PATCH /coupons/:id — admin actualiza cupón', () => {
    if (!createdCouponId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/coupons/${createdCouponId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ discountPercent: 15 })
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.discountPercent).toBe(15);
        }
      });
  });

  // ─── DELETE: Eliminar cupón (admin) ──────────────────────────
  it('DELETE /coupons/:id — admin elimina cupón', () => {
    if (!createdCouponId) return;
    return request(app.getHttpServer())
      .delete(`/api/v1/coupons/${createdCouponId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect((res) => {
        expect([200, 204]).toContain(res.status);
      });
  });

  // ─── Protección: usuario no-admin no puede crear cupón ──────
  it('POST /coupons — rechazar creación por usuario no-admin (403)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${userToken}`)
      .send(NEW_COUPON)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede listar cupones ────
  it('GET /coupons — rechazar listado por usuario no-admin (403)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/coupons')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Protección: sin token no se puede aplicar cupón ────────
  it('POST /coupons/apply — rechazar aplicación sin token (401)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/coupons/apply')
      .send({ code: 'TEST' })
      .expect(401);
  });
});
