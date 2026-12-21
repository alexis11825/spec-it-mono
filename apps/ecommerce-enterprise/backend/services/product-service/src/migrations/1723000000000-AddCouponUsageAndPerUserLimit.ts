import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCouponUsageAndPerUserLimit1723000000000 implements MigrationInterface {
  name = 'AddCouponUsageAndPerUserLimit1723000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Tabla de uso de cupones por usuario
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS coupon_usages (
        id         SERIAL PRIMARY KEY,
        user_id    INTEGER NOT NULL,
        coupon_id  INTEGER NOT NULL,
        order_id   INTEGER NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        CONSTRAINT fk_coupon_usages_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
        CONSTRAINT fk_coupon_usages_order  FOREIGN KEY (order_id)  REFERENCES orders(id) ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_coupon_usages_user_coupon ON coupon_usages(user_id, coupon_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_coupon_usages_order ON coupon_usages(order_id)`);

    // Columna per_user_limit en coupons (default: 1 uso por usuario)
    await queryRunner.query(`ALTER TABLE coupons ADD COLUMN IF NOT EXISTS per_user_limit INTEGER NOT NULL DEFAULT 1`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS coupon_usages`);
    await queryRunner.query(`ALTER TABLE coupons DROP COLUMN IF EXISTS per_user_limit`);
  }
}
