import { DataSource } from 'typeorm';

// Exportación para la CLI de migraciones de TypeORM
// Configuración inline (sin @project/db) para que la CLI pueda resolverla

export const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'ecommerce',
  schema: process.env.DB_SCHEMA || 'public',
  // Debe permanecer en false: con synchronize activo, `migration:generate`
  // aplicaría los cambios al esquema en vez de sólo calcular el diff.
  synchronize: false,
  logging: ['error', 'warn', 'migration'],
  migrations: ['src/migrations/*{.ts,.js}'],
  migrationsRun: false,
  // Entidades necesarias para generar migraciones
  entities: [
    'apps/ecommerce-enterprise/backend/services/product-service/src/app/product.entity.ts',
    'libs/outbox/src/outbox-mensaje.entity.ts',
   ],
});
