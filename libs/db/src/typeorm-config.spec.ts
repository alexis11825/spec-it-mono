import { ConfigService } from '@nestjs/config';
import { createTypeOrmConfig, getMigrationDataSourceConfig } from './typeorm-config';

interface PgOptions {
  type: string;
  host?: string;
  port?: number;
  password?: string;
  ssl?: unknown;
  synchronize?: boolean;
  migrations?: string[];
  extra: { ssl?: unknown; poolSize?: number };
}

describe('TypeORM Config', () => {
  let configService: Partial<Record<string, any>>;

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        const config: Record<string, any> = {
          DB_PASSWORD: 'secure_password',
          DB_HOST: 'db_host',
          DB_PORT: 6543,
          DB_USERNAME: 'admin',
          DB_NAME: 'test_db',
          DB_SCHEMA: 'test_schema',
          NODE_ENV: 'development',
        };
        return config[key] !== undefined ? config[key] : defaultValue;
      }),
    };
  });

  describe('createTypeOrmConfig', () => {
    it('debería lanzar un error si DB_PASSWORD no está configurada', () => {
      configService.get = jest.fn((key: string) => (key === 'DB_PASSWORD' ? undefined : 'val'));
      expect(() => createTypeOrmConfig(configService as ConfigService, 'test_service')).toThrow(
        'DB_PASSWORD no está configurada',
      );
    });

    it('debería generar la configuración correcta para desarrollo', () => {
      const config = createTypeOrmConfig(configService as ConfigService, 'test_service') as unknown as PgOptions;
      expect(config.type).toBe('postgres');
      expect(config.host).toBe('db_host');
      expect(config.port).toBe(6543);
      expect(config.synchronize).toBe(false);
      expect(config.extra.ssl).toBeUndefined();
      expect(config.extra.poolSize).toBe(5); // Dev default
    });

    it('debería generar la configuración correcta para producción con SSL', () => {
      configService.get = jest.fn((key: string, defaultValue?: any) => {
        if (key === 'NODE_ENV') return 'production';
        if (key === 'DB_PASSWORD') return 'prod_pass';
        return defaultValue;
      });

      const config = createTypeOrmConfig(configService as ConfigService, 'test_service') as unknown as PgOptions;
      expect(config.extra.ssl).toEqual({ rejectUnauthorized: true });
      expect(config.ssl).toEqual({ rejectUnauthorized: true });
      expect(config.extra.poolSize).toBe(10); // Prod default
    });
  });

  describe('getMigrationDataSourceConfig', () => {
    it('debería lanzar un error si process.env.DB_PASSWORD no está configurada', () => {
      delete process.env.DB_PASSWORD;
      expect(() => getMigrationDataSourceConfig()).toThrow('DB_PASSWORD no está configurada');
    });

    it('debería generar la configuración de migraciones correctamente', () => {
      process.env.DB_PASSWORD = 'migration_pass';
      process.env.DB_PORT = '7000';
      
      const config = getMigrationDataSourceConfig() as unknown as PgOptions;
      expect(config.type).toBe('postgres');
      expect(config.password).toBe('migration_pass');
      expect(config.port).toBe(7000);
      expect(config.migrations).toEqual(['src/migrations/*{.ts,.js}']);
    });
  });
});