import { Injectable, LoggerService as NestLoggerService, Optional } from '@nestjs/common';
import { CORRELATION_ID_CTX } from './correlation-id.middleware';

// Colores ANSI que usa NestJS por defecto para cada nivel de log
const COLORES_NIVEL: Record<string, string> = {
  info: '\x1B[32m',     // verde  (clrGreen)
  error: '\x1B[31m',    // rojo   (clrRed)
  warn: '\x1B[33m',     // amarillo (clrYellow)
  debug: '\x1B[35m',    // magenta (clrMagenta)
  verbose: '\x1B[36m',  // cyan   (clrCyan)
};
const RESET = '\x1B[39m';
const BOLD = '\x1B[1m';

/**
 * Servicio de logging estructurado en formato JSON con soporte para:
 * - Correlation ID automático por request
 * - Contexto de servicio (service name)
 * - Nivel de log configurable
 * - Trace ID de OpenTelemetry (cuando está disponible)
 * - Colores ANSI en el campo "nivel" (solo en TTY, igual que NestJS)
 *
 * En producción con alto tráfico: considerar migrar a nestjs-pino para mejor rendimiento.
 */
@Injectable()
export class JsonLoggerService implements NestLoggerService {
  private readonly context?: string;
  private readonly serviceName: string;

  constructor(context?: string) {
    this.context = context;
    this.serviceName = process.env.SERVICE_NAME || process.env.OTEL_SERVICE_NAME || 'ecommerce';
  }

  log(message: any, context?: string) {
    this.emitir('info', message, context);
  }

  error(message: any, trace?: string, context?: string) {
    this.emitir('error', message, context, trace);
  }

  warn(message: any, context?: string) {
    this.emitir('warn', message, context);
  }

  debug(message: any, context?: string) {
    this.emitir('debug', message, context);
  }

  verbose(message: any, context?: string) {
    this.emitir('verbose', message, context);
  }

  private serializarMensaje(mensaje: any): string {
    if (typeof mensaje === 'string') return mensaje;
    if (mensaje instanceof Error) {
      return mensaje.message || mensaje.constructor.name;
    }
    try {
      const str = JSON.stringify(mensaje);
      return str === '{}' && mensaje?.message ? mensaje.message : str;
    } catch {
      return String(mensaje);
    }
  }

  private emitir(nivel: string, mensaje: any, context?: string, trace?: string) {
    const entrada: Record<string, any> = {
      timestamp: new Date().toISOString(),
      nivel,
      servicio: this.serviceName,
      contexto: context || this.context || 'App',
      mensaje: this.serializarMensaje(mensaje),
    };

    // Agregar correlation ID si está disponible en AsyncLocalStorage
    const correlationId = this.getCorrelationId();
    if (correlationId) {
      entrada.correlationId = correlationId;
    }

    // Agregar trace ID de OpenTelemetry si está disponible
    const traceId = this.getTraceId();
    if (traceId) {
      entrada.traceId = traceId;
    }

    if (trace) entrada.trace = trace;

    const lineaBase = JSON.stringify(entrada);
    let linea: string;

    // Colorear el campo "nivel" a menos que NO_COLOR esté definido
    // NestJS siempre colorea por defecto; respetar NO_COLOR y FORCE_COLOR
    if (!process.env.NO_COLOR || process.env.FORCE_COLOR) {
      const color = COLORES_NIVEL[nivel] || RESET;
      // Ensure we match the exact format including spaces around colon for consistency
      linea = lineaBase.replace(
        `"nivel":"${nivel}"`,
        `"nivel":"${BOLD}${color}${nivel}${RESET}"`,
      );
    } else {
      linea = lineaBase;
    }

    if (nivel === 'error') process.stderr.write(linea + '\n');
    else process.stdout.write(linea + '\n');
  }

  private getCorrelationId(): string | undefined {
    try {
      // Intentar obtener del AsyncLocalStorage si está configurado
      const { asyncLocalStorage } = require('./correlation-async-local');
      const store = asyncLocalStorage?.getStore?.();
      return store?.[CORRELATION_ID_CTX];
    } catch {
      return undefined;
    }
  }

  private getTraceId(): string | undefined {
    try {
      // OpenTelemetry active context
      const { trace, context: otelContext } = require('@opentelemetry/api');
      const activeCtx = otelContext.active();
      if (activeCtx) {
        const span = trace.getSpan(activeCtx);
        if (span) {
          return span.spanContext().traceId;
        }
      }
      return undefined;
    } catch {
      return undefined;
    }
  }
}
