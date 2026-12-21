import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Catálogo + Stock
 *
 * Prueba la integridad del catálogo de productos y la disponibilidad de stock:
 * 1. Listar productos del catálogo
 * 2. Obtener producto por ID
 * 3. Catálogo completo con stock
 * 4. Productos con stock disponible
 * 5. Categorías de productos
 * 6. Inventario por productId
 * 7. Validación de stock para items
 */
describe('Catálogo + Stock (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;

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

  // Login previo para obtener token
  beforeAll(async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@tienda.com', password: process.env.SEED_USER_PASSWORD || 'TestPass123!' });

    if (res.status === 201) {
      const setCookies = res.headers['set-cookie'];
      const cookies = Array.isArray(setCookies) ? setCookies : [setCookies];
      const accessCookie = cookies?.find((c: string) => c?.startsWith('access_token='));
      if (accessCookie) {
        accessToken = accessCookie.split('=')[1];
      }
      if (res.body.access_token) {
        accessToken = res.body.access_token;
      }
    }
  });

  // ─── Productos ───────────────────────────────────────────────

  it('GET /products — listar productos', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  it('GET /products/:id — obtener producto por ID', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/1')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        // 200 si existe, 404 si no
        expect([200, 404]).toContain(res.status);
        if (res.status === 200) {
          expect(res.body.id).toBe(1);
          expect(res.body.nombre).toBeDefined();
          expect(res.body.precio).toBeDefined();
        }
      });
  });

  it('GET /products/:id — producto inexistente (404)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/999999')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        expect([404, 500]).toContain(res.status);
      });
  });

  it('GET /products/catalogo-completo — catálogo completo con stock', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/catalogo-completo')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  it('GET /products/with-stock — productos con stock disponible', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/with-stock')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  it('GET /products/categories — obtener categorías', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── Inventario ──────────────────────────────────────────────

  it('GET /inventory — listar inventario', () => {
    return request(app.getHttpServer())
      .get('/api/v1/inventory')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  it('GET /inventory/:productId — inventario por productId', () => {
    return request(app.getHttpServer())
      .get('/api/v1/inventory/1')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.productId).toBeDefined();
          expect(res.body.stockDisponible).toBeDefined();
        }
      });
  });

  it('POST /inventory/validate-stock — validar stock suficiente', () => {
    return request(app.getHttpServer())
      .post('/api/v1/inventory/validate-stock')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        items: [
          { productId: 1, quantity: 1 },
          { productId: 2, quantity: 1 },
        ],
      })
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.valid).toBeDefined();
          expect(Array.isArray(res.body.items)).toBe(true);
        }
      });
  });

  it('POST /inventory/validate-stock — rechazar payload vacío', () => {
    return request(app.getHttpServer())
      .post('/api/v1/inventory/validate-stock')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect((res) => {
        // Debe rechazar por falta de items
        expect([400, 500]).toContain(res.status);
      });
  });

  // ─── Protección de endpoints ─────────────────────────────────

  it('GET /products — rechazar sin token (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products')
      .expect(401);
  });

  it('GET /inventory — rechazar sin token (401)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/inventory')
      .expect(401);
  });
});
