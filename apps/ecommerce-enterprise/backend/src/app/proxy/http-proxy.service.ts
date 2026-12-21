import { Injectable, Logger } from '@nestjs/common';
import { HttpClient } from '../common/http-client';
import { AppConfigService } from '../common/app-config.service';
import { getRequestContext } from '../common/request-context';

interface ServiceRoute {
  baseUrl: string;
  name: string;
}

/**
 * Servicio genérico de proxy HTTP.
 * Reenvía peticiones del gateway a los microservicios internos.
 */
@Injectable()
export class HttpProxyService {
  private readonly logger = new Logger(HttpProxyService.name);
  private readonly services: Map<string, ServiceRoute> = new Map();

  constructor(
    private readonly http: HttpClient,
    private readonly config: AppConfigService,
  ) {
    this.services.set('products', {
      baseUrl: `${this.config.productServiceUrl}/api/v1`,
      name: 'product-service',
    });
    this.services.set('orders', {
      baseUrl: `${this.config.orderServiceUrl}/api/v1`,
      name: 'order-service',
    });
    this.services.set('payments', {
      baseUrl: `${this.config.paymentServiceUrl}/api/v1`,
      name: 'payment-service',
    });
    this.services.set('inventory', {
      baseUrl: `${this.config.inventoryServiceUrl}/api/v1`,
      name: 'inventory-service',
    });
  }

  async forward(
    serviceKey: string,
    path: string,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    body?: unknown,
    headers?: Record<string, string>,
    query?: Record<string, string | number>,
  ): Promise<unknown> {
    const route = this.services.get(serviceKey);
    if (!route) {
      throw new Error(`Servicio "${serviceKey}" no registrado en el gateway`);
    }

    const url = `${route.baseUrl}/${path}`;
    const queryString = query && Object.keys(query).length
      ? '?' + new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString()
      : '';
    this.logger.debug(`→ ${method} ${url}${queryString} [${route.name}]`);

    const ctx = getRequestContext();
    const propagatedHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (ctx?.authorization) propagatedHeaders['authorization'] = ctx.authorization;
    if (ctx?.correlationId) propagatedHeaders['x-correlation-id'] = ctx.correlationId;
    if (ctx?.idempotencyKey) propagatedHeaders['x-idempotency-key'] = ctx.idempotencyKey;

    try {
      const response = await this.http.request(method, `${url}${queryString}`, {
        body,
        headers: { ...propagatedHeaders, ...headers },
      });
      return response;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`✗ ${method} ${url} → ${message}`);
      throw error;
    }
  }
}
