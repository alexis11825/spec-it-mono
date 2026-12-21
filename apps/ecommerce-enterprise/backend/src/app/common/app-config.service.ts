import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Servicio de configuración tipado que envuelve ConfigService de @nestjs/config.
 * Centraliza el acceso a variables de entorno con tipos seguros.
 *
 * Las credenciales y secretos usan getOrThrow() — la app falla al arrancar si faltan.
 * Los valores de desarrollo (host, puerto) conservan defaults solo para uso local.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  // ── General ──────────────────────────────────────────────────

  /** Puerto del servicio. Por defecto 3000. */
  get port(): number {
    return this.configService.get<number>('PORT', 3000);
  }

  /** Entorno actual (development, production, test). */
  get env(): string {
    return this.configService.get<string>('NODE_ENV', 'development');
  }

  /** ¿Estamos en producción? */
  get isProduction(): boolean {
    return this.env === 'production';
  }

  // ── Base de datos ────────────────────────────────────────────

  get dbHost(): string {
    return this.configService.get<string>('DB_HOST', 'localhost');
  }

  get dbPort(): number {
    return this.configService.get<number>('DB_PORT', 5432);
  }

  get dbUsername(): string {
    return this.configService.get<string>('DB_USERNAME', 'postgres');
  }

  get dbPassword(): string {
    return this.getOrThrow('DB_PASSWORD');
  }

  get dbName(): string {
    return this.configService.get<string>('DB_NAME', 'ecommerce');
  }

  // ── JWT ──────────────────────────────────────────────────────

  get jwtSecret(): string {
    return this.getOrThrow('JWT_SECRET');
  }

  get jwtRefreshSecret(): string {
    return this.getOrThrow('JWT_REFRESH_SECRET');
  }

  get jwtExpiresIn(): string {
    return this.configService.get<string>('JWT_EXPIRES_IN', '1h');
  }

  // ── Microservicios ───────────────────────────────────────────

  get productServiceUrl(): string {
    return this.configService.get<string>('PRODUCT_SERVICE_URL', 'http://localhost:3001');
  }

  get orderServiceUrl(): string {
    return this.configService.get<string>('ORDER_SERVICE_URL', 'http://localhost:3002');
  }

  get paymentServiceUrl(): string {
    return this.configService.get<string>('PAYMENT_SERVICE_URL', 'http://localhost:3003');
  }

  get inventoryServiceUrl(): string {
    return this.configService.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');
  }

  get notificationServiceUrl(): string {
    return this.configService.get<string>('NOTIFICATION_SERVICE_URL', 'http://localhost:3005');
  }

  // ── Odoo ─────────────────────────────────────────────────────

  get odooUrl(): string {
    return this.configService.get<string>('ODOO_URL', 'http://localhost:8069');
  }

  get odooDb(): string {
    return this.configService.get<string>('ODOO_DB', 'odoo');
  }

  get odooUser(): string {
    return this.getOrThrow('ODOO_USER');
  }

  get odooApiKey(): string {
    return this.getOrThrow('ODOO_API_KEY');
  }

  // ── EnZona ──────────────────────────────────────────────────

  get enzonaMerchantUuid(): string {
    return this.getOrThrow('ENZONA_MERCHANT_UUID');
  }

  get enzonaApiKey(): string {
    return this.getOrThrow('ENZONA_API_KEY');
  }

  get enzonaSecret(): string {
    return this.getOrThrow('ENZONA_SECRET');
  }

  // ── Redis ────────────────────────────────────────────────────

  get redisHost(): string {
    return this.configService.get<string>('REDIS_HOST', 'localhost');
  }

  get redisPort(): number {
    return this.configService.get<number>('REDIS_PORT', 6379);
  }

  get redisPassword(): string {
    return this.getOrThrow('REDIS_PASSWORD');
  }

  // ── Helpers ──────────────────────────────────────────────────

  /** Obtiene una variable de entorno arbitraria con valor por defecto. */
  get(key: string, defaultValue?: string): string {
    return this.configService.get<string>(key, defaultValue ?? '');
  }

  /** Obtiene una variable de entorno obligatoria. Lanza error si no existe. */
  getOrThrow(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new Error(`Variable de entorno "${key}" no configurada`);
    }
    return value;
  }
}
