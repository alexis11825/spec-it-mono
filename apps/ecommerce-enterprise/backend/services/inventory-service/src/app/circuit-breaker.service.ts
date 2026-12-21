import { Injectable, Logger } from '@nestjs/common';
import CircuitBreaker from 'opossum';
import { OdooService } from '@project/odoo-client';
import axios, { AxiosRequestConfig } from 'axios';
import https from 'https';
import fs from 'fs';

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);

  private readonly httpsAgent: https.Agent;
  private readonly cbHttpGet: CircuitBreaker<any, any>;
  private readonly cbHttpPost: CircuitBreaker<any, any>;
  private readonly cbHttpPatch: CircuitBreaker<any, any>;
  private readonly cbOdooCreateRecord: CircuitBreaker<any, any>;
  private readonly cbOdooSearchRead: CircuitBreaker<any, any>;
  private readonly cbOdooUpdateRecord: CircuitBreaker<any, any>;
  private readonly cbOdooExecuteMethod: CircuitBreaker<any, any>;

  constructor(private readonly odoo: OdooService) {
    const rejectUnauthorized = process.env.INTERNAL_REJECT_UNAUTHORIZED !== 'false';
    const caCertPath = process.env.INTERNAL_CA_CERT || '';

    const agentOptions: https.AgentOptions = {
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxSockets: 10,
      rejectUnauthorized,
    };

    if (!rejectUnauthorized) {
      this.logger.warn('⚠️ Verificación SSL DESHABILITADA para circuit breaker HTTP — no usar en producción');
    }

    if (caCertPath) {
      try {
        agentOptions.ca = fs.readFileSync(caCertPath);
      } catch (err: any) {
        this.logger.error(`No se pudo leer certificado CA interno en ${caCertPath}: ${err.message}`);
      }
    }

    this.httpsAgent = new https.Agent(agentOptions);

    const opts: CircuitBreaker.Options = {
      timeout: 30000,
      errorThresholdPercentage: 60,
      resetTimeout: 60000,
      volumeThreshold: 5,
    };

    this.cbHttpGet = new CircuitBreaker(
      (url: string, config?: AxiosRequestConfig) => {
        const isHttps = url.startsWith('https');
        return axios.get(url, { timeout: 15000, ...config, httpsAgent: isHttps ? this.httpsAgent : undefined });
      },
      { ...opts, name: 'HttpGet' },
    );
    this.cbHttpGet.fallback(() => null);
    this.registrarEventos(this.cbHttpGet);

    this.cbHttpPost = new CircuitBreaker(
      (url: string, data?: unknown, config?: AxiosRequestConfig) => {
        const isHttps = url.startsWith('https');
        return axios.post(url, data, { timeout: 15000, ...config, httpsAgent: isHttps ? this.httpsAgent : undefined });
      },
      { ...opts, name: 'HttpPost' },
    );
    this.cbHttpPost.fallback(() => null);
    this.registrarEventos(this.cbHttpPost);

    this.cbHttpPatch = new CircuitBreaker(
      (url: string, data?: unknown, config?: AxiosRequestConfig) => {
        const isHttps = url.startsWith('https');
        return axios.patch(url, data, { timeout: 15000, ...config, httpsAgent: isHttps ? this.httpsAgent : undefined });
      },
      { ...opts, name: 'HttpPatch' },
    );
    this.cbHttpPatch.fallback(() => null);
    this.registrarEventos(this.cbHttpPatch);

    this.cbOdooCreateRecord = new CircuitBreaker(
      (model: string, data: Record<string, unknown>) => this.odoo.createRecord(model, data),
      { ...opts, name: 'OdooCreateRecord' },
    );
    this.cbOdooCreateRecord.fallback(() => null);
    this.registrarEventos(this.cbOdooCreateRecord);

    this.cbOdooSearchRead = new CircuitBreaker(
      (model: string, domain: unknown[], fields?: string[], limit?: number) =>
        this.odoo.searchRead(model, domain, fields, limit),
      { ...opts, name: 'OdooSearchRead' },
    );
    this.cbOdooSearchRead.fallback(() => []);
    this.registrarEventos(this.cbOdooSearchRead);

    this.cbOdooUpdateRecord = new CircuitBreaker(
      (model: string, id: number, data: Record<string, unknown>) => this.odoo.updateRecord(model, id, data),
      { ...opts, name: 'OdooUpdateRecord' },
    );
    this.cbOdooUpdateRecord.fallback(() => ({}));
    this.registrarEventos(this.cbOdooUpdateRecord);

    this.cbOdooExecuteMethod = new CircuitBreaker(
      (model: string, method: string, args: unknown[]) => this.odoo.executeMethod(model, method, args as any),
      { ...opts, name: 'OdooExecuteMethod' },
    );
    this.cbOdooExecuteMethod.fallback(() => null);
    this.registrarEventos(this.cbOdooExecuteMethod);
  }

  async httpGet(url: string, config?: AxiosRequestConfig): Promise<any> {
    return this.cbHttpGet.fire(url, config);
  }

  async httpPost(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<any> {
    return this.cbHttpPost.fire(url, data, config);
  }

  async httpPatch(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<any> {
    return this.cbHttpPatch.fire(url, data, config);
  }

  async crearRegistroOdoo(model: string, data: Record<string, unknown>): Promise<unknown> {
    return this.cbOdooCreateRecord.fire(model, data);
  }

  async buscarRegistrosOdoo(model: string, domain: unknown[], fields?: string[], limit?: number): Promise<any[]> {
    return this.cbOdooSearchRead.fire(model, domain, fields, limit);
  }

  async actualizarRegistroOdoo(model: string, id: number, data: Record<string, unknown>): Promise<void> {
    await this.cbOdooUpdateRecord.fire(model, id, data);
  }

  async ejecutarMetodoOdoo(model: string, method: string, args: unknown[]): Promise<unknown> {
    return this.cbOdooExecuteMethod.fire(model, method, args);
  }

  private registrarEventos(cb: CircuitBreaker<any, any>) {
    cb.on('open', () => this.logger.warn(`Circuit Breaker [${cb.name}] ABIERTO`));
    cb.on('halfOpen', () => this.logger.log(`Circuit Breaker [${cb.name}] MEDIO-ABIERTO`));
    cb.on('close', () => this.logger.log(`Circuit Breaker [${cb.name}] CERRADO`));
    cb.on('fallback', () => this.logger.warn(`Circuit Breaker [${cb.name}] usando FALLBACK`));
    cb.on('timeout', () => this.logger.warn(`Circuit Breaker [${cb.name}] TIMEOUT`));
    cb.on('reject', () => this.logger.warn(`Circuit Breaker [${cb.name}] RECHAZADO (circuito abierto)`));
  }
}
