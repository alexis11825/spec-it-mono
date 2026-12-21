import { Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@project/service-auth';
import { SupplierPurchaseSyncService } from './supplier-purchase-sync.service';

/**
 * Disparador manual de la sincronización de compras. Igual que
 * `POST /products/sync-odoo`, se deja sin autenticación para poder forzarla
 * desde operaciones; es idempotente y sólo lee de Odoo.
 */
@ApiTags('Compras')
@Controller('supplier-purchases')
export class SupplierPurchasesController {
  constructor(private readonly sync: SupplierPurchaseSyncService) {}

  @Public()
  @Post('sync')
  @ApiOperation({ summary: 'Sincronizar las líneas de compra desde Odoo (purchase.order.line)' })
  sincronizar() {
    return this.sync.syncPurchases();
  }
}
