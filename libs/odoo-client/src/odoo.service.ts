import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import http from 'http';
import https from 'https';
import fs from 'fs';

/**
 * Servicio que implementa el protocolo JSON-RPC de Odoo 18.
 *
 * Usa autenticación por API key (header `Authorization: Bearer <api_key>`)
 * o por usuario/contraseña contra `/web/session/authenticate`.
 *
 * Variables de entorno requeridas:
 *   ODOO_URL                — URL base de Odoo (ej: https://odoo.tudominio.com)
 *   ODOO_DB                 — Nombre de la base de datos de Odoo
 *   ODOO_USER               — Usuario de Odoo (email o login)
 *   ODOO_API_KEY            — API key o contraseña del usuario
 *   ODOO_REJECT_UNAUTHORIZED — 'false' para deshabilitar verificación SSL (solo dev)
 *   ODOO_CA_CERT             — Ruta al certificado CA para conexiones HTTPS (opcional)
 */
@Injectable()
export class OdooService implements OnModuleInit {
  private readonly logger = new Logger(OdooService.name);
  private client: AxiosInstance;
  private odooUrl: string;
  private odooDb: string;
  private odooUser: string;
  private odooApiKey: string;
  private uid: number | null = null;
  private authPromise: Promise<number> | null = null;

  private static readonly MAX_RETRIES = 2;
  private static readonly RETRY_DELAY_MS = 1000;

  constructor(private readonly config: ConfigService) {
    this.odooUrl = this.config.get<string>('ODOO_URL', 'http://localhost:8069');
    this.odooDb = this.config.get<string>('ODOO_DB', 'odoo_db');
    this.odooUser = this.config.get<string>('ODOO_USER', 'api_user');
    this.odooApiKey = this.config.get<string>('ODOO_API_KEY', '');

    const isHttps = this.odooUrl.startsWith('https');
    const rejectUnauthorized = this.config.get<string>('ODOO_REJECT_UNAUTHORIZED') !== 'false';

    if (isHttps && !rejectUnauthorized) {
      this.logger.warn('⚠️ Verificación SSL DESHABILITADA para Odoo — no usar en producción');
    }

    let httpsAgent: https.Agent | undefined;
    if (isHttps) {
      const caCertPath = this.config.get<string>('ODOO_CA_CERT', '');
      const agentOptions: https.AgentOptions = {
        keepAlive: true,
        keepAliveMsecs: 30000,
        maxSockets: 10,
        rejectUnauthorized,
      };
      if (caCertPath) {
        try {
          const ca = fs.readFileSync(caCertPath);
          agentOptions.ca = ca;
          this.logger.log(`Certificado CA cargado desde ${caCertPath}`);
        } catch (err: any) {
          this.logger.error(`No se pudo leer el certificado CA en ${caCertPath}: ${err.message}`);
        }
      }
      httpsAgent = new https.Agent(agentOptions);
    }

    const httpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 30000, maxSockets: 10 });

    this.client = axios.create({
      // Axios tomaría HTTP(S)_PROXY del entorno; las llamadas a Odoo deben ir
      // directas (mismo criterio que http-client.ts y el SDK de EnZona).
      proxy: false,
      baseURL: this.odooUrl,
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
      httpAgent: !isHttps ? httpAgent : undefined,
      httpsAgent,
    });
  }

  async onModuleInit() {
    if (!this.odooApiKey) {
      this.logger.warn('ODOO_API_KEY no configurada — las llamadas a Odoo fallarán');
      return;
    }
    for (let attempt = 0; attempt <= OdooService.MAX_RETRIES; attempt++) {
      try {
        this.uid = await this.autenticar();
        this.logger.log(`Conectado a Odoo como uid=${this.uid}`);
        return;
      } catch (err: any) {
        this.logger.warn(`No se pudo autenticar con Odoo (intento ${attempt + 1}/${OdooService.MAX_RETRIES + 1}): ${err.message}`);
        if (attempt < OdooService.MAX_RETRIES) {
          await OdooService.delay(OdooService.RETRY_DELAY_MS * (attempt + 1));
        }
      }
    }
    this.logger.error('No se pudo autenticar con Odoo tras varios intentos — se reintentará en la primera llamada');
  }

  /**
   * Autenticación JSON-RPC contra Odoo.
   * Llama a `/web/session/authenticate` para obtener el uid.
   */
  private async autenticar(): Promise<number> {
    // Autenticación directa sin usar jsonRpc para evitar recursión
    const payload = {
      jsonrpc: '2.0',
      method: 'call',
      params: {
        service: 'common',
        method: 'authenticate',
        args: [this.odooDb, this.odooUser, this.odooApiKey, {}],
      },
    };
    const { data } = await this.client.post('/jsonrpc', payload);
    if (data.error) {
      const msg = data.error.data?.message || JSON.stringify(data.error);
      this.logger.error(`Odoo auth error: ${msg}`);
      throw new Error('Odoo auth: no se recibió uid');
    }
    const uid = data.result;
    if (!uid) {
      throw new Error('Odoo auth: no se recibió uid');
    }
    return uid;
  }

  private static isConnectionError(err: any): boolean {
    const msg = err?.message || '';
    return (
      msg.includes('socket hang up') ||
      msg.includes('ECONNRESET') ||
      msg.includes('EPIPE') ||
      msg.includes('ETIMEDOUT') ||
      msg.includes('ECONNREFUSED') ||
      err?.code === 'ECONNRESET' ||
      err?.code === 'EPIPE' ||
      err?.code === 'ETIMEDOUT' ||
      err?.code === 'ECONNREFUSED'
    );
  }

  private static delay(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }

  /**
   * Single-flight para autenticación: si ya hay una autenticación en vuelo,
   * retorna la misma Promise para evitar múltiples llamadas simultáneas.
   */
  private async asegurarUid(): Promise<number> {
    if (this.uid) return this.uid;
    if (this.authPromise) return this.authPromise;
    this.authPromise = this.autenticar();
    try {
      this.uid = await this.authPromise;
      return this.uid;
    } catch (err) {
      this.uid = null;
      throw err;
    } finally {
      this.authPromise = null;
    }
  }

  /**
   * Ejecuta una llamada JSON-RPC genérica a Odoo.
   * Reintenta automáticamente errores de conexión (socket hang up, ECONNRESET, etc.)
   * y re-autentica si la sesión expiró (con single-flight para evitar race conditions).
   */
  private async jsonRpc(service: string, method: string, args: any[]): Promise<any> {
    await this.asegurarUid();

    let lastError: any;
    for (let attempt = 0; attempt <= OdooService.MAX_RETRIES; attempt++) {
      try {
        const payload = {
          jsonrpc: '2.0',
          method: 'call',
          params: {
            service,
            method,
            args: [this.odooDb, this.uid, this.odooApiKey, ...args],
          },
        };

        const { data } = await this.client.post('/jsonrpc', payload);

        if (data.error) {
          const msg = data.error.data?.message || JSON.stringify(data.error);
          this.logger.error(`Odoo JSON-RPC error [${service}.${method}]: ${msg}`);
          throw new Error(`Odoo error: ${msg}`);
        }

        return data.result;
      } catch (err: any) {
        lastError = err;
        if (OdooService.isConnectionError(err)) {
          this.logger.warn(`Error de conexión en jsonRpc [${service}.${method}] (intento ${attempt + 1}/${OdooService.MAX_RETRIES + 1}): ${err.message}`);
          this.uid = null;
          if (attempt < OdooService.MAX_RETRIES) {
            await OdooService.delay(OdooService.RETRY_DELAY_MS * (attempt + 1));
            try { await this.asegurarUid(); } catch { /* se reintentará */ }
          }
        } else {
          throw err;
        }
      }
    }
    throw lastError;
  }

  /**
   * Crea un registro en un modelo de Odoo.
   * @param model    Nombre del modelo (ej: 'sale.order')
   * @param data     Campos del registro a crear
   * @param context  Contexto opcional de Odoo (ej. active_model/active_ids para asistentes)
   * @returns        ID del registro creado
   */
  async createRecord(
    model: string,
    data: Record<string, any>,
    context?: Record<string, any>,
  ): Promise<{ id: number }> {
    const args: any[] = [model, 'create', [data]];
    if (context) args.push({ context });
    const id = await this.jsonRpc('object', 'execute_kw', args);
    this.logger.log(`Registro creado en ${model}: id=${id}`);
    return { id };
  }

  /**
   * Busca y lee registros de un modelo de Odoo.
   * @param model   Nombre del modelo (ej: 'product.product')
   * @param domain  Dominio de búsqueda de Odoo (ej: [['active', '=', true]])
   * @param fields  Campos a devolver (opcional)
   * @param limit   Máximo de registros (opcional)
   */
  async searchRead(
    model: string,
    domain: any[] = [],
    fields?: string[],
    limit?: number,
  ): Promise<any[]> {
    const kwargs: Record<string, any> = {};
    if (fields) kwargs.fields = fields;
    if (limit) kwargs.limit = limit;

    const result = await this.jsonRpc('object', 'execute_kw', [
      model,
      'search_read',
      [domain],
      kwargs,
    ]);
    this.logger.log(`searchRead ${model}: ${result?.length ?? 0} registros`);
    return result || [];
  }

  /**
   * Actualiza un registro en un modelo de Odoo.
   * @param model  Nombre del modelo
   * @param id     ID del registro a actualizar
   * @param data   Campos a modificar
   */
  async updateRecord(model: string, id: number, data: Record<string, any>): Promise<void> {
    await this.jsonRpc('object', 'execute_kw', [
      model,
      'write',
      [[id], data],
    ]);
    this.logger.log(`Registro actualizado en ${model}: id=${id}`);
  }

  /**
   * Elimina un registro en un modelo de Odoo.
   * @param model  Nombre del modelo
   * @param id     ID del registro a eliminar
   */
  async deleteRecord(model: string, id: number): Promise<void> {
    await this.jsonRpc('object', 'execute_kw', [
      model,
      'unlink',
      [[id]],
    ]);
    this.logger.log(`Registro eliminado en ${model}: id=${id}`);
  }

  /**
   * Busca IDs de registros que cumplan el dominio.
   * @param model   Nombre del modelo
   * @param domain  Dominio de búsqueda
   */
  async search(model: string, domain: any[] = []): Promise<number[]> {
    const ids = await this.jsonRpc('object', 'execute_kw', [
      model,
      'search',
      [domain],
    ]);
    return ids || [];
  }

  /**
   * Ejecuta un método en un modelo de Odoo (ej: action_confirm, action_done).
   * @param model   Nombre del modelo (ej: 'stock.move')
   * @param method  Método a ejecutar (ej: 'action_confirm')
   * @param ids     IDs de los registros sobre los que ejecutar el método
   * @param kwargs  Argumentos nombrados opcionales
   */
  async executeMethod(
    model: string,
    method: string,
    ids: number[],
    kwargs?: Record<string, any>,
    context?: Record<string, any>,
  ): Promise<any> {
    const mergedKwargs: Record<string, any> | undefined =
      kwargs || context ? { ...(kwargs ?? {}), ...(context ? { context } : {}) } : undefined;
    const args: any[] = [model, method, ids];
    if (mergedKwargs) args.push(mergedKwargs);
    const result = await this.jsonRpc('object', 'execute_kw', args);
    this.logger.log(`executeMethod ${model}.${method}(${ids}): OK`);
    return result;
  }

  /**
   * Lee registros por ID.
   * @param model   Nombre del modelo
   * @param ids     Lista de IDs
   * @param fields  Campos a devolver
   */
  async read(model: string, ids: number[], fields?: string[]): Promise<any[]> {
    const kwargs: Record<string, any> = {};
    if (fields) kwargs.fields = fields;

    const result = await this.jsonRpc('object', 'execute_kw', [
      model,
      'read',
      [ids],
      kwargs,
    ]);
    return result || [];
  }
}
