import { EnvValidatorService } from './env-validator.service';

describe('EnvValidatorService', () => {
  let service: EnvValidatorService;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    service = new EnvValidatorService();
    originalEnv = { ...process.env };

    // Infraestructura común: DB/Redis siempre se exigen; CORS y URLs internas
    // solo en producción, pero se definen aquí para los casos que la simulan.
    process.env.DB_HOST = 'localhost';
    process.env.REDIS_HOST = 'localhost';
    process.env.CORS_ORIGINS = 'http://localhost:4200';
    process.env.PRODUCT_SERVICE_URL = 'http://localhost:3001';
    process.env.ORDER_SERVICE_URL = 'http://localhost:3002';
    process.env.PAYMENT_SERVICE_URL = 'http://localhost:3003';
    process.env.INVENTORY_SERVICE_URL = 'http://localhost:3004';
    process.env.NOTIFICATION_SERVICE_URL = 'http://localhost:3005';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('onModuleInit', () => {
    it('no debe lanzar error si todas las variables requeridas están presentes para api-gateway', () => {
      process.env.SERVICE_NAME = 'api-gateway';
      process.env.PORT = '3000';
      process.env.DB_PASSWORD = 'test';
      process.env.JWT_SECRET = 'secret';
      process.env.JWT_REFRESH_SECRET = 'refresh';

      expect(() => service.onModuleInit()).not.toThrow();
    });

    it('debe lanzar error si falta PORT para api-gateway', () => {
      process.env.SERVICE_NAME = 'api-gateway';
      process.env.DB_PASSWORD = 'test';
      process.env.JWT_SECRET = 'secret';
      process.env.JWT_REFRESH_SECRET = 'refresh';
      delete process.env.PORT;

      expect(() => service.onModuleInit()).toThrow(/PORT/);
    });

    it('debe lanzar error si falta DB_PASSWORD para api-gateway', () => {
      process.env.SERVICE_NAME = 'api-gateway';
      process.env.PORT = '3000';
      process.env.JWT_SECRET = 'secret';
      process.env.JWT_REFRESH_SECRET = 'refresh';
      delete process.env.DB_PASSWORD;

      expect(() => service.onModuleInit()).toThrow(/DB_PASSWORD/);
    });

    it('debe lanzar error si faltan JWT_SECRET y JWT_REFRESH_SECRET para api-gateway', () => {
      process.env.SERVICE_NAME = 'api-gateway';
      process.env.PORT = '3000';
      process.env.DB_PASSWORD = 'test';
      delete process.env.JWT_SECRET;
      delete process.env.JWT_REFRESH_SECRET;

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        const msg = (error as Error).message;
        expect(msg).toContain('JWT_SECRET');
        expect(msg).toContain('JWT_REFRESH_SECRET');
      }
    });

    it('debe usar "api-gateway" como servicio por defecto si SERVICE_NAME no está definido', () => {
      delete process.env.SERVICE_NAME;
      delete process.env.PORT;

      expect(() => service.onModuleInit()).toThrow(/Variables de entorno faltantes para api-gateway/);
    });

    describe('product-service', () => {
      beforeEach(() => {
        process.env.SERVICE_NAME = 'product-service';
      });

      it('debe requerir variables de Odoo y DB para product-service', () => {
        process.env.PORT = '3001';
        delete process.env.DB_PASSWORD;
        delete process.env.ODOO_URL;
        delete process.env.ODOO_DB;
        delete process.env.ODOO_USER;
        delete process.env.ODOO_API_KEY;

        try {
          service.onModuleInit();
          fail('Debería haber lanzado un error');
        } catch (error) {
          const msg = (error as Error).message;
          expect(msg).toContain('DB_PASSWORD');
          expect(msg).toContain('ODOO_URL');
          expect(msg).toContain('ODOO_DB');
          expect(msg).toContain('ODOO_USER');
          expect(msg).toContain('ODOO_API_KEY');
        }
      });

      it('no debe lanzar error si todas las variables de product-service están presentes', () => {
        process.env.PORT = '3001';
        process.env.DB_PASSWORD = 'test';
        process.env.ODOO_URL = 'http://odoo:8069';
        process.env.ODOO_DB = 'odoo';
        process.env.ODOO_USER = 'admin';
        process.env.ODOO_API_KEY = 'admin';

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });

    describe('order-service', () => {
      beforeEach(() => {
        process.env.SERVICE_NAME = 'order-service';
      });

      it('debe requerir DB_PASSWORD para order-service', () => {
        process.env.PORT = '3002';
        delete process.env.DB_PASSWORD;

        expect(() => service.onModuleInit()).toThrow(/DB_PASSWORD/);
      });

      it('no debe lanzar error si todas las variables de order-service están presentes', () => {
        process.env.PORT = '3002';
        process.env.DB_PASSWORD = 'test';

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });

    describe('payment-service', () => {
      beforeEach(() => {
        process.env.SERVICE_NAME = 'payment-service';
        process.env.NODE_ENV = 'test';
        process.env.PAYMENT_WEBHOOK_URL = 'https://pagos.ecommerce.test/api/v1/payments/webhook';
        process.env.ENZONA_STATIC_QR_ENABLED = 'false';
        delete process.env.CONSUMER_KEY;
        delete process.env.CONSUMER_SECRET;
        delete process.env.ENZONA_USERNAME;
        delete process.env.ENZONA_PASSWORD;
      });

      const setPaymentBaseVars = () => {
        process.env.PORT = '3003';
        process.env.DB_PASSWORD = 'test';
        process.env.ENZONA_MERCHANT_UUID = 'uuid';
      };

      it('debe requerir variables de EnZona y DB para payment-service', () => {
        setPaymentBaseVars();
        delete process.env.ENZONA_MERCHANT_UUID;
        process.env.ENZONA_USERNAME = 'user';
        process.env.ENZONA_PASSWORD = 'pass';

        expect(() => service.onModuleInit()).toThrow(/ENZONA_MERCHANT_UUID/);
      });

      it('no debe lanzar error si todas las variables de payment-service están presentes', () => {
        setPaymentBaseVars();
        process.env.CONSUMER_KEY = 'key';
        process.env.CONSUMER_SECRET = 'secret';

        expect(() => service.onModuleInit()).not.toThrow();
      });

      it('debe aceptar ENZONA_STATIC_QR_VENDOR_ID como alternativa a ENZONA_FUNDING_SOURCE_UUID', () => {
        setPaymentBaseVars();
        process.env.CONSUMER_KEY = 'key';
        process.env.CONSUMER_SECRET = 'secret';
        process.env.ENZONA_STATIC_QR_ENABLED = 'true';
        delete process.env.ENZONA_FUNDING_SOURCE_UUID;
        process.env.ENZONA_STATIC_QR_VENDOR_ID = '0424b00fca6c7a4d9e8bfe572490393c48';

        expect(() => service.onModuleInit()).not.toThrow();
      });

      it('debe exigir funding source o vendor ID cuando el QR estático está activo', () => {
        setPaymentBaseVars();
        process.env.CONSUMER_KEY = 'key';
        process.env.CONSUMER_SECRET = 'secret';
        process.env.ENZONA_STATIC_QR_ENABLED = 'true';
        delete process.env.ENZONA_FUNDING_SOURCE_UUID;
        delete process.env.ENZONA_STATIC_QR_VENDOR_ID;

        expect(() => service.onModuleInit()).toThrow(/ENZONA_STATIC_QR_VENDOR_ID/);
      });

      it('debe listar todas las variables faltantes en el mensaje de error', () => {
        setPaymentBaseVars();
        process.env.ENZONA_USERNAME = 'user';
        process.env.ENZONA_PASSWORD = 'pass';
        delete process.env.PORT;
        delete process.env.DB_PASSWORD;
        delete process.env.ENZONA_MERCHANT_UUID;

        try {
          service.onModuleInit();
          fail('Debería haber lanzado un error');
        } catch (error) {
          const msg = (error as Error).message;
          expect(msg).toContain('PORT');
          expect(msg).toContain('DB_PASSWORD');
          expect(msg).toContain('ENZONA_MERCHANT_UUID');
        }
      });

      it('debe exigir PAYMENT_WEBHOOK_URL si no estamos en mock de desarrollo', () => {
        setPaymentBaseVars();
        process.env.CONSUMER_KEY = 'key';
        process.env.CONSUMER_SECRET = 'secret';
        delete process.env.PAYMENT_WEBHOOK_URL;

        expect(() => service.onModuleInit()).toThrow(/PAYMENT_WEBHOOK_URL/);
      });

      it('debe rechazar una PAYMENT_WEBHOOK_URL que apunte a localhost', () => {
        setPaymentBaseVars();
        process.env.CONSUMER_KEY = 'key';
        process.env.CONSUMER_SECRET = 'secret';
        process.env.PAYMENT_WEBHOOK_URL = 'http://localhost:3000/api/v1/payments/webhook';

        expect(() => service.onModuleInit()).toThrow(/no es una URL pública válida/);
      });

      it('debe rechazar PAYMENT_WEBHOOK_URL en producción aunque ENZONA_MOCK=true', () => {
        process.env.NODE_ENV = 'production';
        process.env.ENZONA_MOCK = 'true';
        // En producción CORS y URLs deben ser públicos: si no, falla antes de
        // llegar a la validación del webhook.
        process.env.CORS_ORIGINS = 'https://pagos.ecommerce.test';
        process.env.FRONTEND_URL = 'https://pagos.ecommerce.test';
        process.env.PRODUCT_SERVICE_URL = 'http://product-service:3001';
        process.env.ORDER_SERVICE_URL = 'http://order-service:3002';
        process.env.PAYMENT_SERVICE_URL = 'http://payment-service:3003';
        process.env.INVENTORY_SERVICE_URL = 'http://inventory-service:3004';
        process.env.NOTIFICATION_SERVICE_URL = 'http://notification-service:3005';
        setPaymentBaseVars();
        process.env.CONSUMER_KEY = 'key';
        process.env.CONSUMER_SECRET = 'secret';
        delete process.env.PAYMENT_WEBHOOK_URL;

        expect(() => service.onModuleInit()).toThrow(/PAYMENT_WEBHOOK_URL/);
      });

      it('debe permitir omitir PAYMENT_WEBHOOK_URL en mock de desarrollo', () => {
        process.env.NODE_ENV = 'development';
        process.env.ENZONA_MOCK = 'true';
        setPaymentBaseVars();
        process.env.ENZONA_USERNAME = 'user';
        process.env.ENZONA_PASSWORD = 'pass';
        delete process.env.PAYMENT_WEBHOOK_URL;

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });

    describe('inventory-service', () => {
      beforeEach(() => {
        process.env.SERVICE_NAME = 'inventory-service';
      });

      it('debe requerir variables de Odoo y DB para inventory-service', () => {
        process.env.PORT = '3004';
        delete process.env.DB_PASSWORD;
        delete process.env.ODOO_URL;

        expect(() => service.onModuleInit()).toThrow(/DB_PASSWORD/);
        expect(() => service.onModuleInit()).toThrow(/ODOO_URL/);
      });

      it('no debe lanzar error si todas las variables de inventory-service están presentes', () => {
        process.env.PORT = '3004';
        process.env.DB_PASSWORD = 'test';
        process.env.ODOO_URL = 'http://odoo:8069';
        process.env.ODOO_DB = 'odoo';
        process.env.ODOO_USER = 'admin';
        process.env.ODOO_API_KEY = 'admin';

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });

    describe('notification-service', () => {
      beforeEach(() => {
        process.env.SERVICE_NAME = 'notification-service';
      });

      it('debe requerir DB_PASSWORD para notification-service', () => {
        process.env.PORT = '3005';
        delete process.env.DB_PASSWORD;

        expect(() => service.onModuleInit()).toThrow(/DB_PASSWORD/);
      });

      it('no debe lanzar error si todas las variables de notification-service están presentes', () => {
        process.env.PORT = '3005';
        process.env.DB_PASSWORD = 'test';

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });

    it('debe requerir PORT para servicio desconocido', () => {
      process.env.SERVICE_NAME = 'unknown-service';
      delete process.env.PORT;

      expect(() => service.onModuleInit()).toThrow(/Variables de entorno faltantes para unknown-service: PORT/);
    });

    it('debe incluir sugerencia de definir variables en el mensaje de error', () => {
      process.env.SERVICE_NAME = 'api-gateway';
      delete process.env.PORT;

      try {
        service.onModuleInit();
        fail('Debería haber lanzado un error');
      } catch (error) {
        expect((error as Error).message).toContain('Defina las variables antes de iniciar el servicio');
      }
    });

    describe('infraestructura y URLs internas (A7)', () => {
      const setGatewayBaseVars = () => {
        process.env.SERVICE_NAME = 'api-gateway';
        process.env.NODE_ENV = 'test';
        process.env.PORT = '3000';
        process.env.DB_PASSWORD = 'test';
        process.env.JWT_SECRET = 'secret';
        process.env.JWT_REFRESH_SECRET = 'refresh';
      };

      it('debe requerir DB_HOST en cualquier entorno', () => {
        setGatewayBaseVars();
        delete process.env.DB_HOST;

        expect(() => service.onModuleInit()).toThrow(/DB_HOST/);
      });

      it('debe requerir REDIS_HOST en cualquier entorno', () => {
        setGatewayBaseVars();
        delete process.env.REDIS_HOST;

        expect(() => service.onModuleInit()).toThrow(/REDIS_HOST/);
      });

      it('debe rechazar valores en blanco como si faltaran', () => {
        setGatewayBaseVars();
        process.env.DB_HOST = '   ';
        process.env.REDIS_HOST = '';

        try {
          service.onModuleInit();
          fail('Debería haber lanzado un error');
        } catch (error) {
          const msg = (error as Error).message;
          expect(msg).toContain('DB_HOST');
          expect(msg).toContain('REDIS_HOST');
        }
      });

      it('no debe exigir CORS_ORIGINS ni URLs internas fuera de producción', () => {
        setGatewayBaseVars();
        delete process.env.CORS_ORIGINS;
        delete process.env.PRODUCT_SERVICE_URL;
        delete process.env.ORDER_SERVICE_URL;
        delete process.env.PAYMENT_SERVICE_URL;
        delete process.env.INVENTORY_SERVICE_URL;
        delete process.env.NOTIFICATION_SERVICE_URL;

        expect(() => service.onModuleInit()).not.toThrow();
      });

      it('debe exigir CORS_ORIGINS en producción', () => {
        setGatewayBaseVars();
        process.env.NODE_ENV = 'production';
        delete process.env.CORS_ORIGINS;

        expect(() => service.onModuleInit()).toThrow(/CORS_ORIGINS/);
      });

      it('debe listar las URLs internas faltantes del gateway en producción', () => {
        setGatewayBaseVars();
        process.env.NODE_ENV = 'production';
        delete process.env.PAYMENT_SERVICE_URL;
        delete process.env.NOTIFICATION_SERVICE_URL;

        try {
          service.onModuleInit();
          fail('Debería haber lanzado un error');
        } catch (error) {
          const msg = (error as Error).message;
          expect(msg).toContain('PAYMENT_SERVICE_URL');
          expect(msg).toContain('NOTIFICATION_SERVICE_URL');
        }
      });

      it('debe exigir las URLs de product y order a inventory-service en producción', () => {
        process.env.SERVICE_NAME = 'inventory-service';
        process.env.NODE_ENV = 'production';
        process.env.PORT = '3004';
        process.env.DB_PASSWORD = 'test';
        process.env.ODOO_URL = 'http://odoo:8069';
        process.env.ODOO_DB = 'odoo';
        process.env.ODOO_USER = 'admin';
        process.env.ODOO_API_KEY = 'admin';
        delete process.env.PRODUCT_SERVICE_URL;

        expect(() => service.onModuleInit()).toThrow(/PRODUCT_SERVICE_URL/);
      });

      it('debe rechazar una URL interna sin esquema http(s)', () => {
        setGatewayBaseVars();
        process.env.PRODUCT_SERVICE_URL = 'product-service:3001';

        expect(() => service.onModuleInit()).toThrow(/PRODUCT_SERVICE_URL no es una URL válida/);
      });

      it('debe rechazar CORS_ORIGINS con orígenes inválidos', () => {
        setGatewayBaseVars();
        process.env.CORS_ORIGINS = 'https://midominio.com,not-a-url';

        expect(() => service.onModuleInit()).toThrow(/CORS_ORIGINS no contiene orígenes válidos/);
      });

      it('debe aceptar CORS_ORIGINS con varios orígenes y comodín', () => {
        setGatewayBaseVars();
        process.env.CORS_ORIGINS = 'https://midominio.com, https://app.midominio.com ,*';

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });

    describe('staging — sin localhost ni fallbacks silenciosos (Fase 4.5)', () => {
      const setStagingGateway = () => {
        process.env.SERVICE_NAME = 'api-gateway';
        process.env.NODE_ENV = 'staging';
        process.env.PORT = '3000';
        process.env.DB_PASSWORD = 'test';
        process.env.JWT_SECRET = 'secret';
        process.env.JWT_REFRESH_SECRET = 'refresh';
        process.env.CORS_ORIGINS = 'https://staging.ecommerce.cu';
        // El entorno de test puede traer FRONTEND_URL de desarrollo (.env).
        process.env.FRONTEND_URL = 'https://staging.ecommerce.cu';
        process.env.PRODUCT_SERVICE_URL = 'http://product-service:3001';
        process.env.ORDER_SERVICE_URL = 'http://order-service:3002';
        process.env.PAYMENT_SERVICE_URL = 'http://payment-service:3003';
        process.env.INVENTORY_SERVICE_URL = 'http://inventory-service:3004';
        process.env.NOTIFICATION_SERVICE_URL = 'http://notification-service:3005';
        // El entorno de test puede traer valores de desarrollo (.env).
        process.env.ENZONA_REJECT_UNAUTHORIZED = 'true';
        process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED = 'true';
        process.env.SMTP_REJECT_UNAUTHORIZED = 'true';
        process.env.ODOO_REJECT_UNAUTHORIZED = 'true';
        process.env.INTERNAL_REJECT_UNAUTHORIZED = 'true';
        process.env.REDIS_REJECT_UNAUTHORIZED = 'true';
        delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      };

      it('debe exigir CORS_ORIGINS en staging igual que en producción', () => {
        setStagingGateway();
        delete process.env.CORS_ORIGINS;

        expect(() => service.onModuleInit()).toThrow(/CORS_ORIGINS/);
      });

      it('debe rechazar CORS_ORIGINS con localhost en staging', () => {
        setStagingGateway();
        process.env.CORS_ORIGINS = 'http://localhost:4200';

        expect(() => service.onModuleInit()).toThrow(/orígenes no públicos en staging/);
      });

      it('debe rechazar CORS_ORIGINS="*" en staging', () => {
        setStagingGateway();
        process.env.CORS_ORIGINS = '*';

        expect(() => service.onModuleInit()).toThrow(/no puede ser "\*"/);
      });

      it('debe rechazar URLs internas con localhost en staging', () => {
        setStagingGateway();
        process.env.PRODUCT_SERVICE_URL = 'http://localhost:3001';

        expect(() => service.onModuleInit()).toThrow(/Configuración no permitida en staging/);
      });

      it('debe exigir FRONTEND_URL a order-service en staging', () => {
        process.env.SERVICE_NAME = 'order-service';
        process.env.NODE_ENV = 'staging';
        process.env.PORT = '3002';
        process.env.DB_PASSWORD = 'test';
        process.env.CORS_ORIGINS = 'https://staging.ecommerce.cu';
        delete process.env.FRONTEND_URL;

        expect(() => service.onModuleInit()).toThrow(/FRONTEND_URL/);
      });

      it('debe rechazar FRONTEND_URL localhost en notification-service', () => {
        process.env.SERVICE_NAME = 'notification-service';
        process.env.NODE_ENV = 'staging';
        process.env.PORT = '3005';
        process.env.DB_PASSWORD = 'test';
        process.env.CORS_ORIGINS = 'https://staging.ecommerce.cu';
        process.env.FRONTEND_URL = 'http://localhost:4200';

        expect(() => service.onModuleInit()).toThrow(/FRONTEND_URL=http:\/\/localhost:4200/);
      });

      it('debe rechazar SSL inseguro en staging', () => {
        setStagingGateway();
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

        expect(() => service.onModuleInit()).toThrow(/CONFIGURACIÓN INSEGURA/);
      });

      it('no debe lanzar error con una configuración de staging completa', () => {
        setStagingGateway();

        expect(() => service.onModuleInit()).not.toThrow();
      });
    });
  });
});
