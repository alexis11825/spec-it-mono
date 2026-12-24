import 'reflect-metadata';
import { DataSource } from 'typeorm';

if (!process.env.DB_PASSWORD) throw new Error('DB_PASSWORD no está configurada');

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'ecommerce_test',
  schema: process.env.DB_SCHEMA || 'public',
  synchronize: false,
  logging: ['error'],
  entities: [
    'apps/ecommerce-enterprise/backend/**/*.entity.ts',
    'libs/**/*.entity.ts',
  ],
});

async function main() {
  await dataSource.initialize();
  await dataSource.synchronize();
  const tablas = await dataSource.query(
    "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
  );
  console.log(`Esquema e2e listo: ${tablas[0].n} tablas en ${dataSource.options.database}`);
  await dataSource.destroy();
}

main().catch(err => {
  console.error('Error inicializando esquema e2e:', err);
  process.exitCode = 1;
});
