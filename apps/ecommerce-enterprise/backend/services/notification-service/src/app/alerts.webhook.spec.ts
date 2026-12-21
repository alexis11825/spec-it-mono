import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { AlertsController } from './alerts.controller';
import { NotificationQueueService } from './notification-queue.service';

/**
 * Verificación a nivel HTTP del receptor de Alertmanager: ruta, prefijo
 * global y contrato de respuesta (lo que consume la config de Alertmanager).
 */
describe('POST /api/v1/alerts (integración)', () => {
  let app: INestApplication;
  let configGet: jest.Mock;

  const payload = {
    version: '4',
    status: 'firing',
    alerts: [
      {
        status: 'firing',
        labels: { alertname: 'TestAlert', severity: 'warning', job: 'manual-test' },
        annotations: { summary: 'Alerta de prueba manual', description: 'canal OK' },
        startsAt: new Date().toISOString(),
      },
    ],
  };

  beforeEach(async () => {
    configGet = jest.fn(() => undefined);

    const moduleRef = await Test.createTestingModule({
      controllers: [AlertsController],
      providers: [
        { provide: ConfigService, useValue: { get: configGet } },
        {
          provide: NotificationQueueService,
          useValue: { encolarNotificacion: jest.fn() },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    // Igual que main.ts: prefijo global api/v1.
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('acepta el webhook de Alertmanager y responde 200 con el recuento', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/alerts')
      .send(payload)
      .expect(200);

    expect(res.body).toEqual({ received: 1, emails: 0 });
  });

  it('rechaza con 401 si ALERTMANAGER_WEBHOOK_TOKEN está definido y falta el header', async () => {
    configGet.mockImplementation((key: string) =>
      key === 'ALERTMANAGER_WEBHOOK_TOKEN' ? 'secreto' : undefined,
    );

    await request(app.getHttpServer()).post('/api/v1/alerts').send(payload).expect(401);
  });

  it('acepta la petición con el bearer correcto', async () => {
    configGet.mockImplementation((key: string) =>
      key === 'ALERTMANAGER_WEBHOOK_TOKEN' ? 'secreto' : undefined,
    );

    const res = await request(app.getHttpServer())
      .post('/api/v1/alerts')
      .set('Authorization', 'Bearer secreto')
      .send(payload)
      .expect(200);

    expect(res.body.received).toBe(1);
  });
});