import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationDifference } from './reconciliation-difference.entity';
import { ReconciliationExportService } from './reconciliation-export.service';
import { ReconciliationParserService } from './reconciliation-parser.service';
import { ReconciliationRun } from './reconciliation-run.entity';
import { ReconciliationService } from './reconciliation.service';

/**
 * Conciliación del reporte mensual de EnZona (M9).
 *
 * `RolesGuard` resuelve `RolesService` porque `RolesModule` es `@Global()`;
 * la autenticación JWT la aporta `AuthModule` en `AppModule`.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ReconciliationRun, ReconciliationDifference])],
  controllers: [ReconciliationController],
  providers: [ReconciliationService, ReconciliationParserService, ReconciliationExportService],
  exports: [ReconciliationService, ReconciliationExportService],
})
export class ReconciliationModule {}
