import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterReconciliationRunCommerceType1785901300000 implements MigrationInterface {
  name = 'AlterReconciliationRunCommerceType1785901300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ensure the comercio column has the correct varchar type
    // The column was already VARCHAR(100) in the database, but TypeORM needs the explicit type in the entity
    await queryRunner.query(`ALTER TABLE reconciliation_runs ALTER COLUMN comercio TYPE varchar(100)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert the column type if needed
    await queryRunner.query(`ALTER TABLE reconciliation_runs ALTER COLUMN comercio TYPE text`);
  }
}