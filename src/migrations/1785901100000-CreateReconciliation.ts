import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crea las tablas de conciliación: reconciliation_runs y reconciliation_differences.
 *
 * Estas tablas registran las corridas de conciliación de EnZona contra los pagos
 * locales. Es de solo lectura: nunca modifica payments ni orders, solo almacena el
 * resultado del cruce para revisión y exportación.
 *
 * Vive en `src/migrations/` (raíz) porque es el glob que usa `data-source.ts`.
 */
export class CreateReconciliation1785901100000 implements MigrationInterface {
  name = 'CreateReconciliation1785901100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Tabla de corridas ───────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS reconciliation_runs (
        id                      SERIAL PRIMARY KEY,
        archivo_nombre          VARCHAR(255) NOT NULL,
        archivo_hash            VARCHAR(64) NOT NULL,
        fecha_desde             TIMESTAMP WITH TIME ZONE,
        fecha_hasta             TIMESTAMP WITH TIME ZONE,
        comercio                VARCHAR(100),
        enzona_operaciones      INTEGER NOT NULL DEFAULT 0,
        enzona_monto_total      DECIMAL(12,2) NOT NULL DEFAULT 0,
        enzona_total_devuelto   DECIMAL(12,2) NOT NULL DEFAULT 0,
        enzona_total_comisiones DECIMAL(12,2) NOT NULL DEFAULT 0,
        local_pagos             INTEGER NOT NULL DEFAULT 0,
        local_monto             DECIMAL(12,2) NOT NULL DEFAULT 0,
        local_reembolsos        INTEGER NOT NULL DEFAULT 0,
        local_monto_reembolsado DECIMAL(12,2) NOT NULL DEFAULT 0,
        total_diferencias       INTEGER NOT NULL DEFAULT 0,
        totales_por_categoria   JSONB NOT NULL DEFAULT '{}',
        ejecutado_por           INTEGER,
        created_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_reconciliation_runs_created_at ON reconciliation_runs(created_at)`,
    );

    // ── Tabla de diferencias ────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS reconciliation_differences (
        id                     SERIAL PRIMARY KEY,
        run_id                 INTEGER NOT NULL,
        categoria              VARCHAR(40) NOT NULL,
        severidad              VARCHAR(10) NOT NULL DEFAULT 'media',
        order_id               INTEGER,
        payment_id             INTEGER,
        monto_enzona           DECIMAL(12,2),
        monto_local            DECIMAL(12,2),
        diferencia             DECIMAL(12,2),
        estado_enzona          VARCHAR(30),
        estado_local           VARCHAR(30),
        tipo_enzona            VARCHAR(60),
        no_operacion           VARCHAR(60),
        no_operacion_comercio  VARCHAR(60),
        descripcion            VARCHAR(255),
        fecha_enzona           TIMESTAMP WITH TIME ZONE,
        usuario                VARCHAR(120),
        comision               DECIMAL(12,2),
        detalle                JSONB,
        created_at             TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_reconciliation_differences_run
          FOREIGN KEY (run_id)
          REFERENCES reconciliation_runs(id)
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_reconciliation_differences_run_id ON reconciliation_differences(run_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_reconciliation_differences_categoria ON reconciliation_differences(categoria)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reconciliation_differences_categoria`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reconciliation_differences_run_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS reconciliation_differences`);

    await queryRunner.query(`DROP INDEX IF EXISTS idx_reconciliation_runs_created_at`);
    await queryRunner.query(`DROP TABLE IF EXISTS reconciliation_runs`);
  }
}