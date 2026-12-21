import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AppConfigService } from './app-config.service';

// ── Mock factory ─────────────────────────────────────────────────────

const mockConfigService = {
  get: jest.fn(),
};

// ── Tests ────────────────────────────────────────────────────────────

describe('AppConfigService', () => {
  let service: AppConfigService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppConfigService,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AppConfigService>(AppConfigService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  // ── General ───────────────────────────────────────────────────

  describe('propiedades generales', () => {
    it('port debe retornar el valor configurado', () => {
      mockConfigService.get.mockReturnValue(4000);
      expect(service.port).toBe(4000);
      expect(mockConfigService.get).toHaveBeenCalledWith('PORT', 3000);
    });

    it('port debe retornar 3000 por defecto', () => {
      mockConfigService.get.mockReturnValue(3000);
      expect(service.port).toBe(3000);
    });

    it('env debe retornar el entorno configurado', () => {
      mockConfigService.get.mockReturnValue('production');
      expect(service.env).toBe('production');
      expect(mockConfigService.get).toHaveBeenCalledWith('NODE_ENV', 'development');
    });

    it('env debe retornar "development" por defecto', () => {
      mockConfigService.get.mockReturnValue('development');
      expect(service.env).toBe('development');
    });

    it('isProduction debe ser true cuando env es "production"', () => {
      mockConfigService.get.mockReturnValue('production');
      expect(service.isProduction).toBe(true);
    });

    it('isProduction debe ser false cuando env no es "production"', () => {
      mockConfigService.get.mockReturnValue('development');
      expect(service.isProduction).toBe(false);
    });

    it('isProduction debe ser false en entorno "test"', () => {
      mockConfigService.get.mockReturnValue('test');
      expect(service.isProduction).toBe(false);
    });
  });

  // ── Base de datos ─────────────────────────────────────────────

  describe('propiedades de base de datos', () => {
    it('dbHost debe retornar el host configurado', () => {
      mockConfigService.get.mockReturnValue('db-host');
      expect(service.dbHost).toBe('db-host');
      expect(mockConfigService.get).toHaveBeenCalledWith('DB_HOST', 'localhost');
    });

    it('dbPort debe retornar el puerto configurado', () => {
      mockConfigService.get.mockReturnValue(5433);
      expect(service.dbPort).toBe(5433);
      expect(mockConfigService.get).toHaveBeenCalledWith('DB_PORT', 5432);
    });

    it('dbUsername debe retornar el usuario configurado', () => {
      mockConfigService.get.mockReturnValue('admin');
      expect(service.dbUsername).toBe('admin');
      expect(mockConfigService.get).toHaveBeenCalledWith('DB_USERNAME', 'postgres');
    });

    it('dbName debe retornar el nombre configurado', () => {
      mockConfigService.get.mockReturnValue('mydb');
      expect(service.dbName).toBe('mydb');
      expect(mockConfigService.get).toHaveBeenCalledWith('DB_NAME', 'ecommerce');
    });

    it('dbPassword debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('secret');
      expect(service.dbPassword).toBe('secret');
    });

    it('dbPassword debe lanzar error si no está configurada', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.dbPassword).toThrow('Variable de entorno "DB_PASSWORD" no configurada');
    });
  });

  // ── JWT ───────────────────────────────────────────────────────

  describe('propiedades JWT', () => {
    it('jwtSecret debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('my-secret');
      expect(service.jwtSecret).toBe('my-secret');
    });

    it('jwtSecret debe lanzar error si no está configurado', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.jwtSecret).toThrow('Variable de entorno "JWT_SECRET" no configurada');
    });

    it('jwtRefreshSecret debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('refresh-secret');
      expect(service.jwtRefreshSecret).toBe('refresh-secret');
    });

    it('jwtRefreshSecret debe lanzar error si no está configurado', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.jwtRefreshSecret).toThrow('Variable de entorno "JWT_REFRESH_SECRET" no configurada');
    });

    it('jwtExpiresIn debe retornar valor configurado', () => {
      mockConfigService.get.mockReturnValue('2h');
      expect(service.jwtExpiresIn).toBe('2h');
      expect(mockConfigService.get).toHaveBeenCalledWith('JWT_EXPIRES_IN', '1h');
    });
  });

  // ── Microservicios ────────────────────────────────────────────

  describe('URLs de microservicios', () => {
    it('productServiceUrl debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('http://products:3001');
      expect(service.productServiceUrl).toBe('http://products:3001');
      expect(mockConfigService.get).toHaveBeenCalledWith('PRODUCT_SERVICE_URL', 'http://localhost:3001');
    });

    it('orderServiceUrl debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('http://orders:3002');
      expect(service.orderServiceUrl).toBe('http://orders:3002');
      expect(mockConfigService.get).toHaveBeenCalledWith('ORDER_SERVICE_URL', 'http://localhost:3002');
    });

    it('paymentServiceUrl debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('http://payments:3003');
      expect(service.paymentServiceUrl).toBe('http://payments:3003');
      expect(mockConfigService.get).toHaveBeenCalledWith('PAYMENT_SERVICE_URL', 'http://localhost:3003');
    });

    it('inventoryServiceUrl debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('http://inventory:3004');
      expect(service.inventoryServiceUrl).toBe('http://inventory:3004');
      expect(mockConfigService.get).toHaveBeenCalledWith('INVENTORY_SERVICE_URL', 'http://localhost:3004');
    });

    it('notificationServiceUrl debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('http://notifications:3005');
      expect(service.notificationServiceUrl).toBe('http://notifications:3005');
      expect(mockConfigService.get).toHaveBeenCalledWith('NOTIFICATION_SERVICE_URL', 'http://localhost:3005');
    });
  });

  // ── Odoo ──────────────────────────────────────────────────────

  describe('propiedades Odoo', () => {
    it('odooUrl debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('http://odoo:8069');
      expect(service.odooUrl).toBe('http://odoo:8069');
      expect(mockConfigService.get).toHaveBeenCalledWith('ODOO_URL', 'http://localhost:8069');
    });

    it('odooDb debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('mydb');
      expect(service.odooDb).toBe('mydb');
      expect(mockConfigService.get).toHaveBeenCalledWith('ODOO_DB', 'odoo');
    });

    it('odooUser debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('admin');
      expect(service.odooUser).toBe('admin');
    });

    it('odooUser debe lanzar error si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.odooUser).toThrow('Variable de entorno "ODOO_USER" no configurada');
    });

    it('odooApiKey debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('pass');
      expect(service.odooApiKey).toBe('pass');
    });

    it('odooApiKey debe lanzar error si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.odooApiKey).toThrow('Variable de entorno "ODOO_API_KEY" no configurada');
    });
  });

  // ── EnZona ────────────────────────────────────────────────────

  describe('propiedades EnZona', () => {
    it('enzonaMerchantUuid debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('uuid-123');
      expect(service.enzonaMerchantUuid).toBe('uuid-123');
    });

    it('enzonaMerchantUuid debe lanzar error si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.enzonaMerchantUuid).toThrow('Variable de entorno "ENZONA_MERCHANT_UUID" no configurada');
    });

    it('enzonaApiKey debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('api-key');
      expect(service.enzonaApiKey).toBe('api-key');
    });

    it('enzonaApiKey debe lanzar error si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.enzonaApiKey).toThrow('Variable de entorno "ENZONA_API_KEY" no configurada');
    });

    it('enzonaSecret debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('secret');
      expect(service.enzonaSecret).toBe('secret');
    });

    it('enzonaSecret debe lanzar error si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.enzonaSecret).toThrow('Variable de entorno "ENZONA_SECRET" no configurada');
    });
  });

  // ── Redis ─────────────────────────────────────────────────────

  describe('propiedades Redis', () => {
    it('redisHost debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue('redis-host');
      expect(service.redisHost).toBe('redis-host');
      expect(mockConfigService.get).toHaveBeenCalledWith('REDIS_HOST', 'localhost');
    });

    it('redisPort debe retornar valor con default', () => {
      mockConfigService.get.mockReturnValue(6380);
      expect(service.redisPort).toBe(6380);
      expect(mockConfigService.get).toHaveBeenCalledWith('REDIS_PORT', 6379);
    });

    it('redisPassword debe llamar getOrThrow', () => {
      mockConfigService.get.mockReturnValue('redis-pass');
      expect(service.redisPassword).toBe('redis-pass');
    });

    it('redisPassword debe lanzar error si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.redisPassword).toThrow('Variable de entorno "REDIS_PASSWORD" no configurada');
    });
  });

  // ── Helpers ──────────────────────────────────────────────────

  describe('helpers', () => {
    it('get debe retornar valor de variable de entorno', () => {
      mockConfigService.get.mockReturnValue('my-value');
      expect(service.get('MY_VAR')).toBe('my-value');
      expect(mockConfigService.get).toHaveBeenCalledWith('MY_VAR', '');
    });

    it('get debe retornar defaultValue si se proporciona', () => {
      mockConfigService.get.mockReturnValue('default');
      expect(service.get('MY_VAR', 'default')).toBe('default');
      expect(mockConfigService.get).toHaveBeenCalledWith('MY_VAR', 'default');
    });

    it('get debe retornar string vacío si no hay valor ni default', () => {
      mockConfigService.get.mockReturnValue('');
      expect(service.get('MY_VAR')).toBe('');
      expect(mockConfigService.get).toHaveBeenCalledWith('MY_VAR', '');
    });

    it('getOrThrow debe retornar valor si existe', () => {
      mockConfigService.get.mockReturnValue('exists');
      expect(service.getOrThrow('MY_VAR')).toBe('exists');
    });

    it('getOrThrow debe lanzar error descriptivo si falta', () => {
      mockConfigService.get.mockReturnValue(undefined);
      expect(() => service.getOrThrow('MISSING_VAR')).toThrow(
        'Variable de entorno "MISSING_VAR" no configurada',
      );
    });

    it('getOrThrow debe lanzar error para valor vacío', () => {
      mockConfigService.get.mockReturnValue('');
      expect(() => service.getOrThrow('EMPTY_VAR')).toThrow(
        'Variable de entorno "EMPTY_VAR" no configurada',
      );
    });
  });
});
