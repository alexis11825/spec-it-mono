import { EnvValidatorService } from './env-validator.service';

describe('EnvValidatorService — SSL/TLS en producción', () => {
  let service: EnvValidatorService;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    service = new EnvValidatorService();
    originalEnv = { ...process.env };

    // Infraestructura común (A7): DB/Redis siempre; CORS y URLs internas en
    // producción. Valores realistas de despliegue: en producción y staging el
    // validador rechaza localhost en estas variables (Fase 4.5).
    process.env.DB_HOST = 'localhost';
    process.env.REDIS_HOST = 'localhost';
    process.env.CORS_ORIGINS = 'https://ecommerce.cu';
    // El entorno de test puede traer FRONTEND_URL de desarrollo (.env).
    process.env.FRONTEND_URL = 'https://ecommerce.cu';
    process.env.PRODUCT_SERVICE_URL = 'http://product-service:3001';
    process.env.ORDER_SERVICE_URL = 'http://order-service:3002';
    process.env.PAYMENT_SERVICE_URL = 'http://payment-service:3003';
    process.env.INVENTORY_SERVICE_URL = 'http://inventory-service:3004';
    process.env.NOTIFICATION_SERVICE_URL = 'http://notification-service:3005';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const setGatewayVars = () => {
    process.env.SERVICE_NAME = 'api-gateway';
    process.env.PORT = '3000';
    process.env.DB_PASSWORD = 'test';
    process.env.JWT_SECRET = 'secret';
    process.env.JWT_REFRESH_SECRET = 'refresh';
  };

  describe('validarSSLProduccion', () => {
    it('no debe lanzar error fuera de producción aunque haya variables inseguras', () => {
      process.env.NODE_ENV = 'development';
      setGatewayVars();
      process.env.ENZONA_REJECT_UNAUTHORIZED = 'false';
      process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED = 'false';
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

      expect(() => service.onModuleInit()).not.toThrow();
    });

    it('debe lanzar error en producción si NODE_TLS_REJECT_UNAUTHORIZED=0', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        const msg = (error as Error).message;
        expect(msg).toContain('CONFIGURACIÓN INSEGURA');
        expect(msg).toContain('NODE_TLS_REJECT_UNAUTHORIZED=0');
      }
    });

    it('debe lanzar error en producción si ENZONA_REJECT_UNAUTHORIZED=false', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.ENZONA_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        const msg = (error as Error).message;
        expect(msg).toContain('ENZONA_REJECT_UNAUTHORIZED=false');
      }
    });

    it('debe lanzar error en producción si TRANSFERMOVIL_REJECT_UNAUTHORIZED=false', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        const msg = (error as Error).message;
        expect(msg).toContain('TRANSFERMOVIL_REJECT_UNAUTHORIZED=false');
      }
    });

    it('debe lanzar error en producción si ODOO_REJECT_UNAUTHORIZED=false', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.ODOO_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        expect((error as Error).message).toContain('ODOO_REJECT_UNAUTHORIZED=false');
      }
    });

    it('debe lanzar error en producción si INTERNAL_REJECT_UNAUTHORIZED=false', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.INTERNAL_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        expect((error as Error).message).toContain('INTERNAL_REJECT_UNAUTHORIZED=false');
      }
    });

    it('debe lanzar error en producción si REDIS_REJECT_UNAUTHORIZED=false', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.REDIS_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        expect((error as Error).message).toContain('REDIS_REJECT_UNAUTHORIZED=false');
      }
    });

    it('debe lanzar error en producción si SMTP_REJECT_UNAUTHORIZED=false', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.SMTP_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        expect((error as Error).message).toContain('SMTP_REJECT_UNAUTHORIZED=false');
      }
    });

    it('debe listar todas las variables inseguras simultáneas', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
      process.env.ENZONA_REJECT_UNAUTHORIZED = 'false';
      process.env.ODOO_REJECT_UNAUTHORIZED = 'false';

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        const msg = (error as Error).message;
        expect(msg).toContain('NODE_TLS_REJECT_UNAUTHORIZED=0');
        expect(msg).toContain('ENZONA_REJECT_UNAUTHORIZED=false');
        expect(msg).toContain('ODOO_REJECT_UNAUTHORIZED=false');
      }
    });

    it('no debe lanzar error en producción si todas las variables SSL son seguras', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      process.env.ENZONA_REJECT_UNAUTHORIZED = 'true';
      process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED = 'true';
      process.env.ODOO_REJECT_UNAUTHORIZED = 'true';
      process.env.INTERNAL_REJECT_UNAUTHORIZED = 'true';
      process.env.REDIS_REJECT_UNAUTHORIZED = 'true';
      process.env.SMTP_REJECT_UNAUTHORIZED = 'true';

      expect(() => service.onModuleInit()).not.toThrow();
    });

    it('no debe lanzar error si las variables *_REJECT_UNAUTHORIZED no están definidas (default=true)', () => {
      process.env.NODE_ENV = 'production';
      setGatewayVars();
      delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      delete process.env.ENZONA_REJECT_UNAUTHORIZED;
      delete process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED;
      delete process.env.ODOO_REJECT_UNAUTHORIZED;
      delete process.env.INTERNAL_REJECT_UNAUTHORIZED;
      delete process.env.REDIS_REJECT_UNAUTHORIZED;
      delete process.env.SMTP_REJECT_UNAUTHORIZED;

      expect(() => service.onModuleInit()).not.toThrow();
    });
  });
});
