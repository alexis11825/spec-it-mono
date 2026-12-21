import { DataSource } from 'typeorm';

// Exportación para la CLI de migraciones de TypeORM
// Configuración inline (sin @project/db) para que la CLI pueda resolverla
if (!process.env.DB_PASSWORD) throw new Error('DB_PASSWORD no está configurada');

export const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'ecommerce',
  schema: process.env.DB_SCHEMA || 'public',
  synchronize: false,
  logging: ['error', 'warn', 'migration'],
  migrations: ['src/migrations/*{.ts,.js}'],
  migrationsRun: false,
  // Entidades necesarias para generar migraciones
  entities: [
    'apps/ecommerce-enterprise/backend/src/app/users/user.entity.ts',
    'apps/ecommerce-enterprise/backend/src/app/auth/revoked-token.entity.ts',
    'apps/ecommerce-enterprise/backend/services/product-service/src/app/product.entity.ts',
    'apps/ecommerce-enterprise/backend/services/order-service/src/app/order.entity.ts',
    'apps/ecommerce-enterprise/backend/services/order-service/src/app/order-item.entity.ts',
    'apps/ecommerce-enterprise/backend/services/payment-service/src/app/payment.entity.ts',
    'apps/ecommerce-enterprise/backend/services/inventory-service/src/app/inventory-item.entity.ts',
    // Outbox y auditoría
    'libs/outbox/src/outbox-mensaje.entity.ts',
    'apps/ecommerce-enterprise/backend/src/app/audit/evento-auditoria.entity.ts',
    // Envíos (M6): zonas provinciales y localidades (pueblos con tarifa propia)
    'apps/ecommerce-enterprise/backend/src/app/shipping/shipping-zone.entity.ts',
    'apps/ecommerce-enterprise/backend/src/app/shipping/shipping-localidad.entity.ts',
    // Ajustes y seguridad (M8)
    'apps/ecommerce-enterprise/backend/src/app/config/config.entity.ts',
    'apps/ecommerce-enterprise/backend/src/app/auth/permission.entity.ts',
    // Conciliación EnZona (M9)
    'apps/ecommerce-enterprise/backend/src/app/reconciliation/reconciliation-run.entity.ts',
    'apps/ecommerce-enterprise/backend/src/app/reconciliation/reconciliation-difference.entity.ts',
  ],
});
