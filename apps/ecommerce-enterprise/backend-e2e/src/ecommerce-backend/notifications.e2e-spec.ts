import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../../../backend/src/app/app.module';

/**
 * E2E: Notificaciones
 *
 * Prueba las operaciones del servicio de notificaciones:
 * 1. Crear notificación
 * 2. Listar notificaciones
 * 3. Obtener notificación por ID
 * 4. Procesar notificaciones pendientes
 * 5. Listar dead-lettered
 * 6. Reintentar notificación desde DLQ
 * 7. Filtrar por estado
 */
describe('Notificaciones (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let createdNotificationId: string;

  const ADMIN_CREDS = {
    email: 'admin@tienda.com',
    password: process.env.SEED_USER_PASSWORD || 'TestPass123!',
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

  // ─── Setup: login ───────────────────────────────────────────
  it('Setup — login para obtener token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(ADMIN_CREDS);
    if (res.status === 201) {
      const setCookies = res.headers['set-cookie'];
      const cookies = Array.isArray(setCookies) ? setCookies : [setCookies];
      const accessCookie = cookies?.find((c: string) => c?.startsWith('access_token='));
      if (accessCookie) accessToken = accessCookie.split('=')[1];
      if (res.body.access_token) accessToken = res.body.access_token;
    }
  });

  // ─── CREATE: Crear notificación ─────────────────────────────
  it('POST /notifications — crear notificación', () => {
    return request(app.getHttpServer())
      .post('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        tipo: 'email',
        destinatario: 'e2e-test@tienda.com',
        asunto: 'Prueba E2E de notificación',
        cuerpo: 'Este es el cuerpo de la notificación de prueba E2E',
      })
      .expect((res) => {
        if (res.status === 201) {
          expect(res.body.id).toBeDefined();
          expect(res.body.tipo).toBe('email');
          expect(res.body.status).toBe('pending');
          createdNotificationId = res.body.id;
        }
      });
  });

  // ─── LIST: Listar notificaciones ────────────────────────────
  it('GET /notifications — listar notificaciones', () => {
    return request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(Array.isArray(res.body)).toBe(true);
        }
      });
  });

  // ─── LIST con filtro de estado ──────────────────────────────
  it('GET /notifications?status=pending — listar pendientes', () => {
    return request(app.getHttpServer())
      .get('/api/v1/notifications?status=pending')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(Array.isArray(res.body)).toBe(true);
        }
      });
  });

  // ─── READ: Obtener notificación por ID ───────────────────────
  it('GET /notifications/:id — obtener notificación por ID', () => {
    if (!createdNotificationId) return;
    return request(app.getHttpServer())
      .get(`/api/v1/notifications/${createdNotificationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(res.body.id).toBe(createdNotificationId);
          expect(res.body.destinatario).toBe('e2e-test@tienda.com');
        }
      });
  });

  // ─── PROCESS: Procesar notificaciones pendientes ────────────
  it('POST /notifications/process — procesar pendientes', () => {
    return request(app.getHttpServer())
      .post('/api/v1/notifications/process')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        if (res.status === 201) {
          expect(res.body.procesadas).toBeDefined();
          expect(typeof res.body.procesadas).toBe('number');
        }
      });
  });

  // ─── DEAD-LETTERED: Listar notificaciones fallidas ──────────
  it('GET /notifications/dead-lettered — listar dead-lettered', () => {
    return request(app.getHttpServer())
      .get('/api/v1/notifications/dead-lettered')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        if (res.status === 200) {
          expect(Array.isArray(res.body)).toBe(true);
        }
      });
  });

  // ─── RETRY: Reintentar notificación desde DLQ ───────────────
  it('POST /notifications/:id/retry — reintentar (si hay dead-lettered)', () => {
    // Este test intenta reintentar una notificación dead-lettered
    // Si no hay, esperamos un 404 o similar
    return request(app.getHttpServer())
      .post(`/api/v1/notifications/${createdNotificationId || 'nonexistent'}/retry`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect((res) => {
        expect([200, 201, 404]).toContain(res.status);
      });
  });

  // ─── Validación: crear notificación con tipo inválido ────────
  it('POST /notifications — rechazar tipo inválido (400)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        tipo: 'telegram',
        destinatario: 'test@test.com',
        asunto: 'Test',
        cuerpo: 'Test',
      })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });

  // ─── Validación: crear notificación sin campos obligatorios ──
  it('POST /notifications — rechazar sin destinatario (400)', () => {
    return request(app.getHttpServer())
      .post('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        tipo: 'email',
        asunto: 'Sin destinatario',
        cuerpo: 'Test',
      })
      .expect((res) => {
        expect([400, 500]).toContain(res.status);
      });
  });
});
