import { Injectable, OnModuleInit } from '@nestjs/common';

/**
 * Variables de entorno requeridas por cada microservicio.
 * Si falta alguna variable crítica, lanza un error descriptivo al arrancar.
 *
 * También valida configuraciones inseguras de SSL/TLS en producción.
 */
@Injectable()
export class EnvValidatorService implements OnModuleInit {
  private readonly requeridas: Record<string, string[]> = {
    'api-gateway': [
      'PORT',
      'DB_HOST',
      'DB_PASSWORD',
      'REDIS_HOST',
      'JWT_SECRET',
      'JWT_REFRESH_SECRET',
    ],
    'product-service': [
      'PORT',
      'DB_HOST',
      'DB_PASSWORD',
      'REDIS_HOST',
      'ODOO_URL',
      'ODOO_DB',
      'ODOO_USER',
      'ODOO_API_KEY',
    ],
    'order-service': [
      'PORT',
      'DB_HOST',
      'DB_PASSWORD',
      'REDIS_HOST',
    ],
    'payment-service': [
      'PORT',
      'DB_HOST',
      'DB_PASSWORD',
      'REDIS_HOST',
      'ENZONA_MERCHANT_UUID',
    ],
    'inventory-service': [
      'PORT',
      'DB_HOST',
      'DB_PASSWORD',
      'REDIS_HOST',
      'ODOO_URL',
      'ODOO_DB',
      'ODOO_USER',
      'ODOO_API_KEY',
    ],
    'notification-service': [
      'PORT',
      'DB_HOST',
      'DB_PASSWORD',
      'REDIS_HOST',
    ],
  };

  /**
   * Variables exigidas en entornos desplegados (production y staging): en
   * desarrollo los valores por defecto (localhost) son válidos y los pone el
   * propio código, pero en staging/producción no debe haber fallbacks.
   */
  private readonly requeridasEnDespliegue: Record<string, string[]> = {
    'api-gateway': [
      'CORS_ORIGINS',
      'PRODUCT_SERVICE_URL',
      'ORDER_SERVICE_URL',
      'PAYMENT_SERVICE_URL',
      'INVENTORY_SERVICE_URL',
      'NOTIFICATION_SERVICE_URL',
    ],
    'product-service': ['CORS_ORIGINS'],
    'order-service': ['CORS_ORIGINS', 'FRONTEND_URL'],
    'payment-service': ['CORS_ORIGINS'],
    'inventory-service': [
      'CORS_ORIGINS',
      'PRODUCT_SERVICE_URL',
      'ORDER_SERVICE_URL',
    ],
    'notification-service': ['CORS_ORIGINS', 'FRONTEND_URL'],
  };

  private readonly urlsServicios = [
    'PRODUCT_SERVICE_URL',
    'ORDER_SERVICE_URL',
    'PAYMENT_SERVICE_URL',
    'INVENTORY_SERVICE_URL',
    'NOTIFICATION_SERVICE_URL',
  ];

  onModuleInit() {
    const servicio = process.env.SERVICE_NAME || 'api-gateway';
    const entornoDesplegado = this.esEntornoDesplegado();
    const vars = [
      ...(this.requeridas[servicio] || ['PORT']),
      ...(entornoDesplegado ? this.requeridasEnDespliegue[servicio] || [] : []),
    ];
    const faltantes = vars.filter(v => !this.tieneValor(v));

    if (faltantes.length > 0) {
      throw new Error(
        `Variables de entorno faltantes para ${servicio}: ${faltantes.join(', ')}. ` +
        `Defina las variables antes de iniciar el servicio.`,
      );
    }

    this.validarUrlsDeServicios(servicio);

    // En staging/producción no se admiten valores de desarrollo filtrados
    // (localhost, 127.0.0.1, *.local) en URLs de servicios ni del frontend.
    if (entornoDesplegado) {
      this.validarSinLocalhostEnDespliegue(servicio);
    }

    // Validate payment-service credentials: accept new CONSUMER_KEY/CONSUMER_SECRET or legacy ENZONA_USERNAME/ENZONA_PASSWORD
    if (servicio === 'payment-service') {
      const hasNewCreds = !!(process.env.CONSUMER_KEY && process.env.CONSUMER_SECRET);
      const hasLegacyCreds = !!(process.env.ENZONA_USERNAME && process.env.ENZONA_PASSWORD);
      if (!(hasNewCreds || hasLegacyCreds)) {
        throw new Error(
          `Variables de entorno incompletas para payment-service: se requiere ` +
          `CONSUMER_KEY + CONSUMER_SECRET (o ENZONA_USERNAME + ENZONA_PASSWORD como fallback).`,
        );
      }

      // El QR estático del comercio necesita la cuenta/funding source asociada o,
      // si sólo se sirve el QR impreso, su contenido en ENZONA_STATIC_QR_VENDOR_ID.
      // Se exige solo si la función está activa para no romper despliegues que
      // aún no la usan.
      const tieneQrEstatico =
        !!(process.env.ENZONA_FUNDING_SOURCE_UUID ?? '').trim() ||
        !!(process.env.ENZONA_STATIC_QR_VENDOR_ID ?? '').trim();
      if (process.env.ENZONA_STATIC_QR_ENABLED !== 'false' && !tieneQrEstatico) {
        throw new Error(
          'Variables de entorno faltantes para payment-service: ENZONA_FUNDING_SOURCE_UUID ' +
          '(cuenta del comercio asociada al QR estático) o ENZONA_STATIC_QR_VENDOR_ID ' +
          '(contenido del QR impreso). Define ENZONA_STATIC_QR_ENABLED=false para desactivarlo.',
        );
      }

      // EnZona llama a notify_url desde su propia infraestructura: si la URL es
      // localhost o falta, el pago nunca se confirma y queda a merced del polling.
      this.validarWebhookPago();
    }

    this.validarSSLProduccion();
  }

  private tieneValor(nombre: string): boolean {
    const valor = process.env[nombre];
    return typeof valor === 'string' && valor.trim().length > 0;
  }

  /**
   * Staging se trata igual que producción: son entornos desplegados y en
   * ambos debe haber configuración explícita, sin fallback a localhost.
   */
  private esEntornoDesplegado(): boolean {
    return process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
  }

  /**
   * Valida el formato de las URLs internas y de CORS. La presencia de las
   * obligatorias ya se comprobó en onModuleInit; aquí solo importa que lo
   * configurado sea utilizable (http/https con host).
   */
  private validarUrlsDeServicios(servicio: string): void {
    for (const clave of [...this.urlsServicios, 'FRONTEND_URL']) {
      if (!this.tieneValor(clave)) continue;

      const valor = process.env[clave]!.trim();
      if (!this.esUrlHttp(valor)) {
        throw new Error(
          `${clave} no es una URL válida: "${valor}" (servicio: ${servicio}). ` +
          'Debe ser absoluta y empezar por http:// o https://.',
        );
      }
    }

    const cors = (process.env.CORS_ORIGINS ?? '').trim();
    if (!cors) return;

    const origenes = cors.split(',').map(o => o.trim()).filter(Boolean);
    const invalidos = origenes.filter(o => !this.esOrigenCorsValido(o));
    if (origenes.length === 0 || invalidos.length > 0) {
      throw new Error(
        `CORS_ORIGINS no contiene orígenes válidos: "${cors}" (servicio: ${servicio}). ` +
        'Use una lista separada por comas de URLs absolutas, por ejemplo ' +
        'https://midominio.com,https://app.midominio.com.',
      );
    }

    if (this.esEntornoDesplegado()) {
      if (origenes.includes('*')) {
        throw new Error(
          `CORS_ORIGINS no puede ser "*" en ${process.env.NODE_ENV} (servicio: ${servicio}). ` +
          'Indique explícitamente los orígenes públicos permitidos.',
        );
      }
      const noPublicos = origenes.filter(o => !this.esUrlPublica(o));
      if (noPublicos.length > 0) {
        throw new Error(
          `CORS_ORIGINS contiene orígenes no públicos en ${process.env.NODE_ENV}: ` +
          `${noPublicos.join(', ')} (servicio: ${servicio}). ` +
          'No use localhost/127.0.0.1/*.local en entornos desplegados.',
        );
      }
    }
  }

  /**
   * Rechaza URLs de servicios internos o del frontend que apunten a localhost
   * en entornos desplegados (valores de desarrollo filtrados por error).
   */
  private validarSinLocalhostEnDespliegue(servicio: string): void {
    const claves = [...this.urlsServicios, 'FRONTEND_URL'];
    const invalidas = claves.filter(clave => {
      if (!this.tieneValor(clave)) return false;
      return !this.esUrlPublica(process.env[clave]!.trim());
    });

    if (invalidas.length > 0) {
      throw new Error(
        `Configuración no permitida en ${process.env.NODE_ENV} (${servicio}): ` +
        `${invalidas.map(c => `${c}=${process.env[c]}`).join(', ')}. ` +
        'No se admiten valores localhost, 127.0.0.1, 0.0.0.0, ::1 ni *.local en entornos desplegados.',
      );
    }
  }

  private esOrigenCorsValido(valor: string): boolean {
    return valor === '*' || this.esUrlHttp(valor);
  }

  private esUrlHttp(valor: string): boolean {
    try {
      const parsed = new URL(valor);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !!parsed.hostname;
    } catch {
      return false;
    }
  }

  /**
   * Exige una `notify_url` pública salvo en modo mock de desarrollo (donde no
   * hay pasarela real). En producción se exige siempre, aunque ENZONA_MOCK=true.
   */
  private validarWebhookPago(): void {
    const url = (process.env.PAYMENT_WEBHOOK_URL ?? '').trim();
    const esMockDesarrollo =
      process.env.ENZONA_MOCK === 'true' && !this.esEntornoDesplegado();

    if (!url) {
      if (esMockDesarrollo) return;
      throw new Error(
        'Variables de entorno faltantes para payment-service: PAYMENT_WEBHOOK_URL. ' +
        'Es la notify_url que EnZona llama desde Internet y debe ser una URL pública ' +
        '(en desarrollo usa un túnel o activa ENZONA_MOCK=true).',
      );
    }

    if (!this.esUrlPublica(url)) {
      throw new Error(
        `PAYMENT_WEBHOOK_URL no es una URL pública válida: "${url}". ` +
        'Debe ser http(s) y apuntar a un host accesible desde Internet ' +
        '(no localhost, 127.0.0.1, 0.0.0.0 ni *.local).',
      );
    }
  }

  private esUrlPublica(valor: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(valor);
    } catch {
      return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host)) return false;
    if (host.endsWith('.local')) return false;

    return true;
  }

  private validarSSLProduccion(): void {
    if (!this.esEntornoDesplegado()) return;

    const insecureVars: string[] = [];

    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      insecureVars.push('NODE_TLS_REJECT_UNAUTHORIZED=0');
    }
    if (process.env.ENZONA_REJECT_UNAUTHORIZED === 'false') {
      insecureVars.push('ENZONA_REJECT_UNAUTHORIZED=false');
    }
    if (process.env.TRANSFERMOVIL_REJECT_UNAUTHORIZED === 'false') {
      insecureVars.push('TRANSFERMOVIL_REJECT_UNAUTHORIZED=false');
    }
    if (process.env.ODOO_REJECT_UNAUTHORIZED === 'false') {
      insecureVars.push('ODOO_REJECT_UNAUTHORIZED=false');
    }
    if (process.env.INTERNAL_REJECT_UNAUTHORIZED === 'false') {
      insecureVars.push('INTERNAL_REJECT_UNAUTHORIZED=false');
    }
    if (process.env.REDIS_REJECT_UNAUTHORIZED === 'false') {
      insecureVars.push('REDIS_REJECT_UNAUTHORIZED=false');
    }
    if (process.env.SMTP_REJECT_UNAUTHORIZED === 'false') {
      insecureVars.push('SMTP_REJECT_UNAUTHORIZED=false');
    }

    if (insecureVars.length > 0) {
      throw new Error(
        `⚠️ CONFIGURACIÓN INSEGURA EN ${process.env.NODE_ENV?.toUpperCase()} — las siguientes variables deshabilitan la verificación SSL: ${insecureVars.join(', ')}. ` +
        `Elimínelas o cámbielas a 'true' antes de desplegar.`,
      );
    }
  }
}
