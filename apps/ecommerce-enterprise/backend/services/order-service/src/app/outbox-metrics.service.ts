import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { OutboxService } from '@project/outbox';
import {
  outboxPendingMessages,
  outboxDeadLetteredMessages,
} from '@project/observability';

interface Conteo {
  canal: string;
  total: number;
}

/**
 * Actualiza los gauges SLO del Outbox (cola pendiente y DLQ) cada 15 s.
 * Prometheus scrapea /metrics del order-service; aquí solo mantenemos los
 * valores frescos. Los canales que se vacían se marcan a 0 para que las
 * alertas de backlog se resuelvan.
 */
@Injectable()
export class OutboxMetricsService {
  private readonly logger = new Logger(OutboxMetricsService.name);
  private readonly canalesVistos = new Set<string>();

  constructor(private readonly outbox: OutboxService) {}

  @Interval(15000)
  async actualizar(): Promise<void> {
    try {
      const [pendientes, dlq] = await Promise.all([
        this.outbox.contarPendientesPorCanal(),
        this.outbox.contarDeadLetteredPorCanal(),
      ]);
      await this.setearGauge(outboxPendingMessages, pendientes);
      await this.setearGauge(outboxDeadLetteredMessages, dlq);
    } catch (error) {
      // Una consulta fallida no debe tumbar el servicio; la siguiente
      // pasada reintenta. La alerta de Outbox atascado captura el caso real.
      this.logger.warn(
        `No se pudieron actualizar las métricas del Outbox: ${(error as Error).message}`,
      );
    }
  }

  private async setearGauge(
    gauge: typeof outboxPendingMessages,
    conteos: Conteo[],
  ): Promise<void> {
    const actuales = new Set<string>();
    for (const { canal, total } of conteos) {
      this.canalesVistos.add(canal);
      actuales.add(canal);
      gauge.set({ canal }, Number(total));
    }
    for (const canal of this.canalesVistos) {
      if (!actuales.has(canal)) gauge.set({ canal }, 0);
    }
  }
}
