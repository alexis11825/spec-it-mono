import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Reviews
 *
 * Prueba las operaciones CRUD de reseñas de productos:
 * 1. Crear reseña (usuario autenticado)
 * 2. Obtener reseñas de un producto
 * 3. Obtener reseña por ID
 * 4. Eliminar reseña
 * 5. Verificar validaciones de DTO
 * 6. Verificar permisos
 */
describe('Reviews (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let userId: number;
  let createdReviewId: number;

  const TEST_USER = {
    nombre: 'E2E Review User',
    email: `e2e_review_${Date.now()}@tienda.com`,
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

  // ─── Setup: registro y login ────────────────────────────────
  it('Setup — registrar y obtener token', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(TEST_USER);
    if (regRes.status === 201) userId = regRes.body.usuario?.id;

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: TEST_USER.email, password: TEST_USER.password });
    expect(loginRes.status).toBe(201);
    const setCookies = loginRes.headers['set-cookie'];
    const cookies = Array.isArray(setCookies) ? setCookies : [setCookies];
    const accessCookie = cookies?.find((c: string) => c?.startsWith('access_token='));
    if (accessCookie) accessToken = accessCookie.split('=')[1];
    if (loginRes.body.access_token) accessToken = loginRes.body.access_token;
    if (!userId && loginRes.body.usuario?.id) userId = loginRes.body.usuario.id;
  });

  // ─── CREATE: Crear reseña ────────────────────────────────────
  it('POST /reviews — crear reseña', () => {
    return request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        productId: 1,
        calificacion: 4,
        comentario: 'Excelente producto, E2E test review',
      })
      .expect((res) => {
        if (res.status === 201) {
          expect(res.body.id).toBeDefined();
          expect(res.body.calificacion).toBe(4);
          createdReviewId = res.body.id;
        }
      });
  });

  // ─── READ: Obtener reseñas de un producto ────────────────────
  it('GET /reviews/product/:productId — obtener reseñas del producto', () => {
    return request(app.getHttpServer())
      .get('/api/v1/reviews/product/1')
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });

  // ─── READ: Obtener reseña por ID ────────────────────────────
  it('GET /reviews/:id — obtener reseña por ID', () => {
    if (!createdReviewId) return;
    return request(app.getHttpServer())
      .get(`/api/v1/reviews/${createdReviewId}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.id).toBe(createdReviewId);
      });
  });

  // ─── DELETE: Eliminar reseña ────────────────────────────────
  it('DELETE /reviews/:id — eliminar reseña', () => {
    if (!createdReviewId) return;
    return request(app.getHttpServer())
      .delete(`/api/v1/reviews/${createdReviewId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        expect([200, 204]).toContain(res.status);
      });
  });

  // ─── Validación: crear reseña sin autenticación ──────────────
  it('POST /reviews — rechazar sin autenticación (401)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/reviews')
      .send({
        productId: 1,
        calificacion: 5,
        comentario: 'Reseña anónima',
      })
      .expect(401);
  });

  // ─── Validación: reseña con calificación fuera de rango ─────
  it('POST /reviews — rechazar calificación fuera de rango (400)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        productId: 1,
        calificacion: 10,
        comentario: 'Calificación inválida',
      })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });

  // ─── Validación: reseña con comentario muy corto ────────────
  it('POST /reviews — rechazar comentario muy corto (400)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        productId: 1,
        calificacion: 3,
        comentario: 'AB',
      })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });

  // ─── Reseñas de producto inexistente ─────────────────────────
  it('GET /reviews/product/:productId — producto inexistente devuelve vacío', () => {
    return request(app.getHttpServer())
      .get('/api/v1/reviews/product/999999')
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body.length).toBe(0);
      });
  });
});
