import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Logger,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Public } from '@project/service-auth';
import { NotificationQueueService } from './notification-queue.service';

export interface AlertmanagerAlert {
  status: 'firing' | 'resolved' | string;
  labels: Record<string, string>;
  annotations?: Record<string, string>;
  startsAt?: string;
}

export interface AlertmanagerPayload {
  version?: string;
  status?: string;
  alerts: AlertmanagerAlert[];
}

/**
 * Receptor de Alertmanager (webhook).
 *
 * Ruta final: POST /api/v1/alerts (prefijo global api/v1).
 *
 * Comportamiento:
 * - Registra cada alerta en los logs JSON del servicio (canal de auditoría).
 * - Si ALERT_EMAIL_TO está definida, encola un email por cada alerta firing
 *   (con dedupKey por fingerprint para no duplicar mientras siga activa).
 * - Responde 200 siempre que el payload sea procesable: si el SMTP está caído
 *   no queremos que Alertmanager entre en bucle de reintentos.
 *
 * Seguridad: si ALERTMANAGER_WEBHOOK_TOKEN está definida, se exige el header
 * `Authorization: Bearer <token>`.
 */
@ApiExcludeController()
@Public()
@Controller('alerts')
export class AlertsController {
  private readonly logger = new Logger(AlertsController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly notificationService: NotificationQueueService,
  ) {}

  @Post()
  @HttpCode(200)
  async recibir(
    @Body() payload: AlertmanagerPayload,
    @Headers('authorization') authorization?: string,
  ): Promise<{ received: number; emails: number }> {
    this.validarToken(authorization);

    const alerts = Array.isArray(payload?.alerts) ? payload.alerts : [];
    let emails = 0;

    for (const alert of alerts) {
      const resumen =
        alert.annotations?.summary ??
        alert.labels?.alertname ??
        'Alerta sin nombre';
      const descripcion = alert.annotations?.description ?? '';
      const severity = (alert.labels?.severity ?? 'warning').toUpperCase();

      if (alert.status === 'firing') {
        this.logger.error(
          `[alertmanager] FIRING [${severity}] ${resumen} — ${descripcion} ` +
            `(job=${alert.labels?.job ?? '-'} canal=${alert.labels?.canal ?? '-'})`,
        );
        emails += await this.enviarEmail(alert, resumen, descripcion);
      } else {
        this.logger.log(
          `[alertmanager] RESOLVED [${severity}] ${resumen} (job=${alert.labels?.job ?? '-'})`,
        );
      }
    }

    return { received: alerts.length, emails };
  }

  private validarToken(authorization?: string): void {
    const esperado = this.config.get<string>('ALERTMANAGER_WEBHOOK_TOKEN');
    if (!esperado) return;
    const esperadoHeader = `Bearer ${esperado}`;
    if (authorization !== esperadoHeader) {
      throw new UnauthorizedException('Token de Alertmanager inválido');
    }
  }

  /** Devuelve 1 si se encoló un email, 0 si no (sin ALERT_EMAIL_TO o error). */
  private async enviarEmail(
    alert: AlertmanagerAlert,
    resumen: string,
    descripcion: string,
  ): Promise<number> {
    const destinatario = (this.config.get<string>('ALERT_EMAIL_TO') ?? '').trim();
    if (!destinatario) return 0;

    const severity = (alert.labels?.severity ?? 'warning').toUpperCase();
    const alertname = alert.labels?.alertname ?? 'Alerta';
    try {
      await this.notificationService.encolarNotificacion({
        tipo: 'email',
        destinatario,
        asunto: `[ALERTA ${severity}] ${alertname} — ${resumen}`,
        cuerpo:
          `Alerta: ${resumen}\n` +
          `Detalle: ${descripcion}\n` +
          `Servicio: ${alert.labels?.job ?? 'desconocido'}\n` +
          `Inicio: ${alert.startsAt ?? 'desconocido'}\n` +
          `\nRunbooks: docs/operacion/ (orden atascada, pago sin confirmar, DLQ, stock)`,
        dedupKey: `alert:${alert.labels?.alertname}:${alert.labels?.job}`,
      });
      return 1;
    } catch (error) {
      // El log ya registró la alerta; un fallo de SMTP no debe re-intentar
      // Alertmanager en bucle (respondería distinto y entraría en retry).
      this.logger.warn(
        `No se pudo encolar el email de alerta: ${(error as Error).message}`,
      );
      return 0;
    }
  }
}
