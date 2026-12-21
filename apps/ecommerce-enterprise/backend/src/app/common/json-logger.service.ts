import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';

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

export type SecurityEventType =
  | 'AUTH_LOGIN_SUCCESS'
  | 'AUTH_LOGIN_FAILURE'
  | 'AUTH_TOKEN_REVOKED'
  | 'AUTH_TOKEN_REFRESH'
  | 'AUTH_MFA_REQUIRED'
  | 'AUTH_MFA_FAILURE'
  | 'CSRF_REJECTED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'PAYMENT_WEBHOOK_INVALID_SIGNATURE'
  | 'PRIVILEGE_ESCALATION_ATTEMPT';

export interface SecurityEvent {
  eventType: SecurityEventType;
  userId?: number;
  email?: string;
  ip?: string;
  details?: Record<string, unknown>;
}

@Injectable()
export class JsonLoggerService implements NestLoggerService {
  private readonly context?: string;

  constructor(context?: string) {
    this.context = context;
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

  security(event: SecurityEvent) {
    this.emitir('warn', {
      security: true,
      ...event,
    }, 'SecurityAudit');
  }

  private emitir(nivel: string, mensaje: any, context?: string, trace?: string) {
    const entrada: Record<string, any> = {
      timestamp: new Date().toISOString(),
      nivel,
      contexto: context || this.context || 'App',
      mensaje: typeof mensaje === 'string' ? mensaje : JSON.stringify(mensaje),
    };
    if (trace) entrada.trace = trace;

    const lineaBase = JSON.stringify(entrada);
    let linea: string;

    if (!process.env.NO_COLOR || process.env.FORCE_COLOR) {
      const color = COLORES_NIVEL[nivel] || RESET;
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
}
