import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Product } from './app';

if (!process.env.DB_PASSWORD) {
  throw new Error('DB_PASSWORD no está configurada');
}

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME ?? 'ecommerce',
  synchronize: false,
  logging: false,
  entities: [Product],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
});
