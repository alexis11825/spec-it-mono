import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../../backend/src/app/app.module';
import { registrarYLogin } from '../support/e2e-helpers';

/**
 * E2E: Notificaciones (contra notification-service directamente)
 *
 * El gateway no expone /notifications, así que estas pruebas hablan con el
 * microservicio (por defecto en http://localhost:3005) validando su contrato:
 * crear, listar, filtrar, consultar por id, procesar y reintentar.
 */
const NOTIFICATIONS_URL =
  process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005';

describe('Notificaciones (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let createdNotificationId: string;

  const TEST_USER = {
    nombre: 'E2E Notifications User',
    email: `e2e_notifications_${Date.now()}@tienda.com`,
    password: 'TestPass123!',
  };

  const auth = (req: request.Test) => req.set('Authorization', `Bearer ${accessToken}`);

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

  it('Setup — usuario autenticado', async () => {
    const user = await registrarYLogin(app, TEST_USER);
    accessToken = user.token;
  });

  it('POST /notifications — crear notificación', async () => {
    const res = await auth(request(NOTIFICATIONS_URL).post('/api/v1/notifications'))
      .send({
        tipo: 'email',
        destinatario: 'e2e-test@tienda.com',
        asunto: 'Prueba E2E de notificación',
        cuerpo: 'Este es el cuerpo de la notificación de prueba E2E',
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.tipo).toBe('email');
    expect(res.body.status).toBe('pending');
    createdNotificationId = res.body.id;
  });

  it('GET /notifications — listar notificaciones', async () => {
    const res = await auth(request(NOTIFICATIONS_URL).get('/api/v1/notifications')).expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /notifications?status=pending — listar pendientes', async () => {
    const res = await auth(
      request(NOTIFICATIONS_URL).get('/api/v1/notifications?status=pending'),
    ).expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /notifications/:id — obtener notificación por ID', async () => {
    const res = await auth(
      request(NOTIFICATIONS_URL).get(`/api/v1/notifications/${createdNotificationId}`),
    ).expect(200);
    expect(res.body.id).toBe(createdNotificationId);
    expect(res.body.destinatario).toBe('e2e-test@tienda.com');
  });

  it('GET /notifications/dead-lettered — listar dead-lettered', async () => {
    const res = await auth(
      request(NOTIFICATIONS_URL).get('/api/v1/notifications/dead-lettered'),
    ).expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('POST /notifications/process — procesar pendientes', async () => {
    const res = await auth(
      request(NOTIFICATIONS_URL).post('/api/v1/notifications/process'),
    );
    expect([200, 201]).toContain(res.status);
    expect(typeof res.body.procesadas).toBe('number');
  });

  it('POST /notifications/:id/retry — reintentar (si hay dead-lettered)', async () => {
    const res = await auth(
      request(NOTIFICATIONS_URL).post(
        `/api/v1/notifications/${createdNotificationId}/retry`,
      ),
    );
    expect([200, 201, 404]).toContain(res.status);
  });

  it('POST /notifications — rechazar tipo inválido (400)', async () => {
    await auth(request(NOTIFICATIONS_URL).post('/api/v1/notifications'))
      .send({
        tipo: 'telegram',
        destinatario: 'test@test.com',
        asunto: 'Test',
        cuerpo: 'Test',
      })
      .expect(400);
  });

  it('POST /notifications — rechazar sin destinatario (400)', async () => {
    await auth(request(NOTIFICATIONS_URL).post('/api/v1/notifications'))
      .send({
        tipo: 'email',
        asunto: 'Sin destinatario',
        cuerpo: 'Test',
      })
      .expect(400);
  });

  it('GET /notifications — rechazar sin token (401)', async () => {
    await request(NOTIFICATIONS_URL).get('/api/v1/notifications').expect(401);
  });
});
