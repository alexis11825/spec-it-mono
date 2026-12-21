import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

/**
 * Crea la configuración TypeORM para un microservicio.
 * Cada servicio usa su propio schema o la misma BD con diferentes tablas.
 *
 * Uso:
 *   TypeOrmModule.forRootAsync({
 *     imports: [ConfigModule],
 *     inject: [ConfigService],
 *     useFactory: (config: ConfigService) =>
 *       createTypeOrmConfig(config, 'product_service'),
 *   }),
 */
export function createTypeOrmConfig(
  config: ConfigService,
  serviceName: string,
): TypeOrmModuleOptions {
  const isProduction = config.get('NODE_ENV') === 'production';
  const dbPassword = config.get('DB_PASSWORD');
  if (!dbPassword) throw new Error('DB_PASSWORD no está configurada');

  return {
    type: 'postgres',
    host: config.get('DB_HOST', 'localhost'),
    port: config.get<number>('DB_PORT', 5432),
    username: config.get('DB_USERNAME', 'postgres'),
    password: dbPassword,
    database: config.get('DB_NAME', 'ecommerce'),
    schema: config.get('DB_SCHEMA', 'public'),
    // Cargar entidades automáticamente desde el directorio del servicio
    autoLoadEntities: true,
    // Solo migraciones — nunca auto-sincronizar en ningún entorno
    synchronize: false,
    // Logging SQL en desarrollo
    logging: config.get('DB_LOGGING', isProduction ? ['error'] : ['error', 'warn']),
    // Pool de conexiones — configurado para todos los entornos
    extra: {
      poolSize: config.get<number>('DB_POOL_SIZE', isProduction ? 10 : 5),
      connectionTimeoutMillis: config.get<number>('DB_CONNECTION_TIMEOUT', 5000),
      idleTimeoutMillis: config.get<number>('DB_IDLE_TIMEOUT', 30000),
      acquireTimeoutMillis: config.get<number>('DB_ACQUIRE_TIMEOUT', 10000),
      ...(isProduction && {
        ssl: { rejectUnauthorized: true },
      }),
    },
    // Opciones de producción
    ...(isProduction
      ? {
          ssl: { rejectUnauthorized: true },
        }
      : {}),
  };
}

/**
 * Configuración para la CLI de migraciones (data-source.ts).
 * No usa ConfigService porque se ejecuta fuera del contexto de NestJS.
 */
export function getMigrationDataSourceConfig(): TypeOrmModuleOptions {
  if (!process.env.DB_PASSWORD) throw new Error('DB_PASSWORD no está configurada');

  return {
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
  };
}
