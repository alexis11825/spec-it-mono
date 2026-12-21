import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { OdooService } from '@project/odoo-client';

@Injectable()
export class OdooHealthIndicator extends HealthIndicator {
  constructor(private readonly odoo: OdooService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const result = await this.odoo.searchRead('res.partner', [['id', '=', 1]], ['id'], 1);
      return this.getStatus(key, true, { recordsChecked: result?.length ?? 0 });
    } catch (err: any) {
      throw new HealthCheckError(
        'Odoo check failed',
        this.getStatus(key, false, { error: err.message }),
      );
    }
  }
}
