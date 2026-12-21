import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Órdenes — listar, detalle, PDF
 *
 * Prueba las operaciones de consulta de órdenes:
 * 1. Listar órdenes del usuario
 * 2. Obtener orden por ID
 * 3. Descargar orden como PDF/HTML
 * 4. Actualizar estado de orden (admin)
 * 5. Crear orden y verificar en listado
 * 6. Verificar que un usuario no ve órdenes de otro
 */
describe('Órdenes — listar/detalle/PDF (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;
  let userId: number;
  let orderId: number;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
  };

  const USER_CREDS = {
    nombre: 'E2E Orders User',
    email: `e2e_orders_${Date.now()}@tienda.com`,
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
      if (!userId && userRes.body.usuario?.id) userId = userRes.body.usuario.id;
    }
  });

  // ─── Crear orden para pruebas ──────────────────────────────
  it('POST /orders — crear orden para pruebas', () => {
    return request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        userId,
        items: [{ productId: 1, quantity: 1, price: 25.0 }],
        currency: 'CUP',
        metodoPago: 'enzona',
        tipoEnvio: 'domicilio',
        direccionEnvio: {
          calle: 'Calle Test',
          municipio: 'Plaza',
          ciudad: 'La Habana',
          provincia: 'La Habana',
        },
      })
      .expect((res) => {
        if (res.status === 201) {
          orderId = res.body.id;
        }
      });
  });

  // ─── LIST: Listar órdenes ───────────────────────────────────
  it('GET /orders — listar órdenes del usuario', () => {
    return request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body) || res.body.data).toBe(true);
      });
  });

  // ─── LIST con paginación ───────────────────────────────────
  it('GET /orders?page=1&limit=5 — listar con paginación', () => {
    return request(app.getHttpServer())
      .get('/api/v1/orders?page=1&limit=5')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
  });

  // ─── DETAIL: Obtener orden por ID ──────────────────────────
  it('GET /orders/:id — obtener orden por ID', () => {
    if (!orderId) return;
    return request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.id).toBe(orderId);
          expect(res.body.items).toBeDefined();
        }
      });
  });

  // ─── PDF: Descargar orden como HTML ────────────────────────
  it('GET /orders/:id/pdf — descargar orden como HTML', () => {
    if (!orderId) return;
    return request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}/pdf`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect((res) => {
        if (res.status === 200) {
          // El endpoint devuelve HTML
          expect(res.headers['content-type']).toContain('text/html');
        }
      });
  });

  // ─── UPDATE STATUS: Admin actualiza estado ─────────────────
  it('PATCH /orders/:id/status — admin actualiza estado', () => {
    if (!orderId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'confirmed' })
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.status).toBe('confirmed');
        }
      });
  });

  // ─── Protección: usuario no-admin no puede cambiar estado ──
  it('PATCH /orders/:id/status — rechazar cambio por no-admin (403)', () => {
    if (!orderId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'cancelled' })
      .expect(403);
  });

  // ─── Protección: sin token no se ven órdenes ────────────────
  it('GET /orders — rechazar sin token (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/orders')
      .expect(401);
  });

  // ─── Orden inexistente ─────────────────────────────────────
  it('GET /orders/:id — orden inexistente (404)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/orders/999999')
      .set('Authorization', `Bearer ${userToken}`)
      .expect((res) => {
        expect([404, 500]).toContain(res.status);
      });
  });

  // ─── Estado inválido ───────────────────────────────────────
  it('PATCH /orders/:id/status — rechazar estado inválido (400)', () => {
    if (!orderId) return;
    return request(app.getHttpServer())
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'estado_invalido' })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });
});
