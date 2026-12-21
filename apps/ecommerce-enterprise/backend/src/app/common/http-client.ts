import { Injectable, HttpException, Logger } from '@nestjs/common';
import axios, { Method } from 'axios';
import https from 'https';
import fs from 'fs';

export interface HttpRequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  params?: Record<string, string>;
}

/**
 * Cliente HTTP ligero basado en axios.
 * Utilizado por el gateway para reenviar peticiones a los microservicios.
 *
 * Soporta verificación SSL/TLS configurable vía variables de entorno:
 *   INTERNAL_REJECT_UNAUTHORIZED — 'false' para deshabilitar (solo dev)
 *   INTERNAL_CA_CERT            — Ruta al certificado CA para HTTPS interno (opcional)
 */
@Injectable()
export class HttpClient {
  private readonly logger = new Logger(HttpClient.name);
  private readonly httpsAgent: https.Agent;

  constructor() {
    const rejectUnauthorized = process.env.INTERNAL_REJECT_UNAUTHORIZED !== 'false';
    const caCertPath = process.env.INTERNAL_CA_CERT || '';

    const agentOptions: https.AgentOptions = {
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxSockets: 50,
      rejectUnauthorized,
    };

    if (!rejectUnauthorized) {
      this.logger.warn('⚠️ Verificación SSL DESHABILITADA para conexiones internas — no usar en producción');
    }

    if (caCertPath) {
      try {
        agentOptions.ca = fs.readFileSync(caCertPath);
        this.logger.log(`Certificado CA interno cargado desde ${caCertPath}`);
      } catch (err: any) {
        this.logger.error(`No se pudo leer el certificado CA interno en ${caCertPath}: ${err.message}`);
      }
    }

    this.httpsAgent = new https.Agent(agentOptions);
  }

  async request(method: string, url: string, options: HttpRequestOptions = {}): Promise<unknown> {
    const isHttps = url.startsWith('https');
    const response = await axios.request({
      proxy: false,
      method: method as Method,
      url,
      data: options.body,
      headers: options.headers,
      params: options.params,
      validateStatus: () => true,
      timeout: 30000,
      httpsAgent: isHttps ? this.httpsAgent : undefined,
    });

    if (response.status >= 400) {
      this.logger.warn(`${method} ${url} → ${response.status}`);
      throw new HttpException(
        response.data?.message || `Error del servicio upstream (${response.status})`,
        response.status,
      );
    }

    return response.data;
  }
}
