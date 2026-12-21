import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { NotificationQueueService } from './notification-queue.service';

describe('AlertsController', () => {
  let controller: AlertsController;
  let encolarNotificacion: jest.Mock;
  let configGet: jest.Mock;

  const alertFiring = {
    status: 'firing',
    labels: { alertname: 'ServiceDown', severity: 'critical', job: 'gateway' },
    annotations: { summary: 'Servicio gateway caído', description: 'Down 1m' },
    startsAt: '2026-12-19T10:00:00Z',
  };

  beforeEach(async () => {
    encolarNotificacion = jest.fn().mockResolvedValue({});
    configGet = jest.fn((key: string) => {
      if (key === 'ALERT_EMAIL_TO') return 'ops@example.com';
      return undefined;
    });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AlertsController],
      providers: [
        { provide: ConfigService, useValue: { get: configGet } },
        {
          provide: NotificationQueueService,
          useValue: { encolarNotificacion },
        },
      ],
    }).compile();

    controller = module.get<AlertsController>(AlertsController);
  });

  it('debe aceptar un payload de Alertmanager y devolver el recuento', async () => {
    const resultado = await controller.recibir({ alerts: [alertFiring] });

    expect(resultado.received).toBe(1);
    expect(resultado.emails).toBe(1);
  });

  it('debe encolar un email para alertas firing con ALERT_EMAIL_TO definida', async () => {
    await controller.recibir({ alerts: [alertFiring] });

    expect(encolarNotificacion).toHaveBeenCalledTimes(1);
    const dto = encolarNotificacion.mock.calls[0][0];
    expect(dto.tipo).toBe('email');
    expect(dto.destinatario).toBe('ops@example.com');
    expect(dto.asunto).toContain('CRITICAL');
    expect(dto.asunto).toContain('ServiceDown');
    expect(dto.dedupKey).toBe('alert:ServiceDown:gateway');
  });

  it('no debe encolar email para alertas resueltas', async () => {
    await controller.recibir({
      alerts: [{ ...alertFiring, status: 'resolved' }],
    });

    expect(encolarNotificacion).not.toHaveBeenCalled();
  });

  it('no debe encolar email si ALERT_EMAIL_TO no está definida', async () => {
    configGet.mockReturnValue(undefined);

    const resultado = await controller.recibir({ alerts: [alertFiring] });

    expect(resultado.emails).toBe(0);
    expect(encolarNotificacion).not.toHaveBeenCalled();
  });

  it('debe responder 200 aunque el email falle (para no reintentar Alertmanager)', async () => {
    encolarNotificacion.mockRejectedValueOnce(new Error('SMTP down'));

    const resultado = await controller.recibir({ alerts: [alertFiring] });

    expect(resultado.received).toBe(1);
    expect(resultado.emails).toBe(0);
  });

  it('debe rechazar con 401 si el token de Alertmanager no coincide', async () => {
    configGet.mockImplementation((key: string) => {
      if (key === 'ALERTMANAGER_WEBHOOK_TOKEN') return 'token-secreto';
      return undefined;
    });

    await expect(
      controller.recibir({ alerts: [alertFiring] }, 'Bearer otro'),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('debe aceptar la petición si el token coincide', async () => {
    configGet.mockImplementation((key: string) => {
      if (key === 'ALERTMANAGER_WEBHOOK_TOKEN') return 'token-secreto';
      if (key === 'ALERT_EMAIL_TO') return undefined;
      return undefined;
    });

    const resultado = await controller.recibir(
      { alerts: [alertFiring] },
      'Bearer token-secreto',
    );

    expect(resultado.received).toBe(1);
  });
});
