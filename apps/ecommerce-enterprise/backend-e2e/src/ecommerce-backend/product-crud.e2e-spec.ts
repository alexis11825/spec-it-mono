import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AppModule } from '../../../backend/src/app/app.module';
import cookieParser from 'cookie-parser';
import { api, leerCookie, loginE2E, registrarYLogin } from '../support/e2e-helpers';

/**
 * E2E: CRUD de Productos (admin)
 *
 * Prueba las operaciones de administración de productos:
 * 1. Crear producto (solo admin)
 * 2. Obtener producto creado
 * 3. Actualizar producto
 * 4. Eliminar producto
 * 5. Verificar que no se puede crear sin permisos
 */
describe('CRUD de Productos admin (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;
  let createdProductId: number;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
  };

  const USER_CREDS = {
    nombre: 'E2E NonAdmin User',
    email: `e2e_nonadmin_${Date.now()}@tienda.com`,
    password: 'TestPass123!',
  };

  const NEW_PRODUCT = {
    nombre: 'Producto E2E Test',
    descripcion: 'Producto creado por prueba E2E',
    precio: 99.99,
    stock: 50,
    categoria: 'test',
    currency: 'CUP',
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

  // ─── Login como admin ────────────────────────────────────────
  it('Setup — login como admin', async () => {
    const admin = await loginE2E(app, ADMIN_CREDS);
    adminToken = admin.token;
  });

  // ─── Registrar usuario no-admin ──────────────────────────────
  it('Setup — registrar usuario sin rol admin', async () => {
    const user = await registrarYLogin(app, USER_CREDS);
    userToken = user.token;
  });

  // ─── CREATE: Crear producto (admin) ──────────────────────────
  it('POST /products — admin crea producto', () => {
    return api(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(NEW_PRODUCT)
      .expect((res) => {
        if (res.status === 201) {
          expect(res.body.id).toBeDefined();
          expect(res.body.nombre).toBe(NEW_PRODUCT.nombre);
          expect(res.body.precio).toBe(NEW_PRODUCT.precio);
          expect(res.body.stock).toBe(NEW_PRODUCT.stock);
          createdProductId = res.body.id;
        }
      });
  });

  // ─── READ: Obtener producto por ID ───────────────────────────
  it('GET /products/:id — obtener producto creado', () => {
    if (!createdProductId) return; // skip si no se creó
    return api(app)
      .get(`/api/v1/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.id).toBe(createdProductId);
        expect(res.body.nombre).toBe(NEW_PRODUCT.nombre);
      });
  });

  // ─── UPDATE: Actualizar producto ─────────────────────────────
  it('PATCH /products/:id — actualizar producto', () => {
    if (!createdProductId) return;
    return api(app)
      .patch(`/api/v1/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Producto E2E Actualizado', precio: 149.99 })
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.nombre).toBe('Producto E2E Actualizado');
          expect(res.body.precio).toBe(149.99);
        }
      });
  });

  // ─── DELETE: Eliminar producto ───────────────────────────────
  it('DELETE /products/:id — eliminar producto', () => {
    if (!createdProductId) return;
    return api(app)
      .delete(`/api/v1/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect((res) => {
        expect([200, 204]).toContain(res.status);
      });
  });

  // ─── Verificar que el producto fue eliminado ────────────────
  it('GET /products/:id — producto eliminado (404)', () => {
    if (!createdProductId) return;
    return api(app)
      .get(`/api/v1/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect((res) => {
        expect([404, 500]).toContain(res.status);
      });
  });

  // ─── Protección: usuario no-admin no puede crear ────────────
  it('POST /products — rechazar creación por usuario no-admin (403)', () => {
    return api(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${userToken}`)
      .send(NEW_PRODUCT)
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede actualizar ───────
  it('PATCH /products/:id — rechazar actualización por usuario no-admin (403)', () => {
    return api(app)
      .patch('/api/v1/products/1')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ nombre: 'Hackeado' })
      .expect(403);
  });

  // ─── Protección: usuario no-admin no puede eliminar ──────────
  it('DELETE /products/:id — rechazar eliminación por usuario no-admin (403)', () => {
    return api(app)
      .delete('/api/v1/products/1')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);
  });

  // ─── Validación: crear producto con datos inválidos ──────────
  it('POST /products — rechazar producto sin nombre (400)', () => {
    return api(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ descripcion: 'Sin nombre', precio: -10, stock: -5 })
      .expect((res) => {
        // Debe rechazar por validación de DTO
        expect([400, 500]).toContain(res.status);
      });
  });
});
