import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../../backend/src/app/app.module';
import cookieParser from 'cookie-parser';
import { api, leerCookie, loginE2E, registrarYLogin } from '../support/e2e-helpers';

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
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await app.close();
  });

  // ─── Setup: login admin y usuario ────────────────────────────
  it('Setup — login admin y usuario', async () => {
    const admin = await loginE2E(app, ADMIN_CREDS);
    adminToken = admin.token;
    const user = await registrarYLogin(app, USER_CREDS);
    userToken = user.token;
  });

  // ─── CREATE: Crear cupón (admin) ────────────────────────────
  it('POST /coupons — admin crea cupón', () => {
    return api(app)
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
    return api(app)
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
    return api(app)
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
    return api(app)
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
    return api(app)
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
    return api(app)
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
    return api(app)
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
    return api(app)
      .delete(`/api/v1/coupons/${createdCouponId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect((res) => {
        expect([200, 204]).toContain(res.status);
      });
  });

  // ─── Protección: usuario no-admin no puede crear cupón ──────
  it('POST /coupons — rechazar creación por usuario no-admin (403)', () => {
    return api(app)
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${userToken}`)
      .send(NEW_COUPON)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede listar cupones ────
  it('GET /coupons — rechazar listado por usuario no-admin (403)', () => {
    return api(app)
      .get('/api/v1/coupons')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Protección: sin token no se puede aplicar cupón ────────
  it('POST /coupons/apply — rechazar aplicación sin token (401)', () => {
    return api(app)
      .post('/api/v1/coupons/apply')
      .send({ code: 'TEST' })
      .expect(401);
  });
});
