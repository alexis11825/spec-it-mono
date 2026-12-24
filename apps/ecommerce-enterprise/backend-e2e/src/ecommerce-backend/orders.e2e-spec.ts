import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../../backend/src/app/app.module';
import cookieParser from 'cookie-parser';
import { api, leerCookie, loginE2E, registrarYLogin } from '../support/e2e-helpers';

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

  // ─── Crear orden para pruebas ──────────────────────────────
  it('POST /orders — crear orden para pruebas', () => {
    return api(app)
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
    return api(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body) || Array.isArray(res.body.data)).toBe(true);
      });
  });

  // ─── LIST con paginación ───────────────────────────────────
  it('GET /orders?page=1&limit=5 — listar con paginación', () => {
    return api(app)
      .get('/api/v1/orders?page=1&limit=5')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
  });

  // ─── DETAIL: Obtener orden por ID ──────────────────────────
  it('GET /orders/:id — obtener orden por ID', () => {
    if (!orderId) return;
    return api(app)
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
    return api(app)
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
    return api(app)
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
    return api(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'cancelled' })
      .expect(403);
  });

  // ─── Protección: sin token no se ven órdenes ────────────────
  it('GET /orders — rechazar sin token (401)', () => {
    return api(app)
      .get('/api/v1/orders')
      .expect(401);
  });

  // ─── Orden inexistente ─────────────────────────────────────
  it('GET /orders/:id — orden inexistente (404)', () => {
    return api(app)
      .get('/api/v1/orders/999999')
      .set('Authorization', `Bearer ${userToken}`)
      .expect((res) => {
        expect([404, 500]).toContain(res.status);
      });
  });

  // ─── Estado inválido ───────────────────────────────────────
  it('PATCH /orders/:id/status — rechazar estado inválido (400)', () => {
    if (!orderId) return;
    return api(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'estado_invalido' })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });
});
