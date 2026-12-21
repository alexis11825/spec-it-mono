import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  BadRequestException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';
import { RedisService } from '@project/redis';
import { IDEMPOTENCIA_REQUERIDA } from './idempotency.decorator';

/** Métodos que pueden crear efectos: los únicos que se deduplican. */
const METODOS_CON_ESCRITURA = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Formato aceptado para la clave (alineado con las columnas VARCHAR(100)). */
const FORMATO_CLAVE = /^[A-Za-z0-9._:-]{8,100}$/;

/**
 * Idempotencia respaldada por Redis.
 *
 * - Allowlist: solo los handlers marcados con `@RequiereIdempotencia()` exigen
 *   el header; en el resto la cabecera es opcional.
 * - Fail-closed: si el endpoint exige la clave y Redis no responde, se devuelve
 *   503 en lugar de procesar el cobro sin protección.
 * - La clave de caché incluye método, ruta y usuario para que una misma clave
 *   no pueda devolver la respuesta de otro endpoint o de otro cliente.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);
  private readonly TTL = 86400; // 24 horas
  /** TTL del lock de procesamiento (segundos) */
  private readonly LOCK_TTL = 60;
  /** Espera entre reintentos cuando otra instancia tiene el lock (ms) */
  private lockEsperaMs = 500;
  /** Máximo de reintentos esperando la respuesta de la otra instancia */
  private lockReintentos = 10;

  constructor(private readonly redis: RedisService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    const metodo = String(request.method ?? '').toUpperCase();
    const requerida = this.esRequerida(context);

    // GET/HEAD/OPTIONS nunca se deduplican salvo que el handler lo pida.
    if (!METODOS_CON_ESCRITURA.has(metodo) && !requerida) {
      return next.handle();
    }

    const idempotencyKey = this.leerClave(request, requerida);
    if (!idempotencyKey) {
      return next.handle();
    }

    const base = this.construirClaveBase(request, idempotencyKey);
    const cacheKey = `${base}:respuesta`;
    const lockKey = `${base}:lock`;

    // 1. Respuesta ya procesada → retornar caché sin tocar el handler
    let cachedResponse: any = null;
    try {
      cachedResponse = await this.obtenerCache(cacheKey);
    } catch (err: any) {
      this.fallarOSeguir(err, requerida, idempotencyKey);
    }
    if (cachedResponse) {
      this.logger.log(`Idempotencia: key ${idempotencyKey} ya procesada, retornando respuesta cacheada`);
      return of(cachedResponse);
    }

    // 2. Lock atómico (SET NX EX): solo una instancia procesa la misma key.
    let lockAdquirido: boolean;
    try {
      lockAdquirido = await this.redis.setNxStrict(lockKey, '1', this.LOCK_TTL);
    } catch (err: any) {
      // Si la ruta exige la clave, esto lanza 503 y no se procesa nada.
      this.fallarOSeguir(err, requerida, idempotencyKey);
      lockAdquirido = true; // ruta opcional: se sigue en modo degradado
    }

    if (!lockAdquirido) {
      this.logger.warn(`Idempotencia: key ${idempotencyKey} siendo procesada por otra instancia, esperando...`);
      for (let intento = 0; intento < this.lockReintentos; intento++) {
        await new Promise(r => setTimeout(r, this.lockEsperaMs));
        try {
          const retryCache = await this.obtenerCache(cacheKey);
          if (retryCache) {
            this.logger.log(`Idempotencia: key ${idempotencyKey} respuesta disponible tras espera`);
            return of(retryCache);
          }
        } catch (err: any) {
          this.fallarOSeguir(err, requerida, idempotencyKey);
        }
      }
      // Nunca procesar el request dos veces: la otra instancia sigue trabajando.
      throw new ConflictException(
        `La solicitud con idempotencyKey=${idempotencyKey} ya está siendo procesada. Reintente en unos segundos.`,
      );
    }

    return next.handle().pipe(
      tap({
        next: async (response) => {
          try {
            await this.guardarCache(cacheKey, response);
            this.logger.log(`Idempotencia: respuesta cacheada para key ${idempotencyKey}`);
          } catch (err: any) {
            this.logger.warn(`Idempotencia: no se pudo guardar cache para key ${idempotencyKey}: ${err.message}`);
          }
        },
        error: async () => {
          // Si el request falla, liberar el lock para permitir un reintento limpio
          try {
            await this.redis.del(lockKey);
          } catch (err: any) {
            this.logger.warn(`Idempotencia: no se pudo liberar lock para key ${idempotencyKey}: ${err.message}`);
          }
        },
      }),
    );
  }

  /** ¿El handler (o su controlador) está en la allowlist de idempotencia? */
  private esRequerida(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const clase = context.getClass();
    return Boolean(
      Reflect.getMetadata(IDEMPOTENCIA_REQUERIDA, handler)
      ?? Reflect.getMetadata(IDEMPOTENCIA_REQUERIDA, clase),
    );
  }

  /** Lee y valida la clave. Sin clave devuelve null (400 si era obligatoria). */
  private leerClave(request: any, requerida: boolean): string | null {
    const raw = request.headers?.['x-idempotency-key'];
    const clave = typeof raw === 'string' ? raw.trim() : '';

    if (!clave) {
      if (requerida) {
        throw new BadRequestException(
          'Falta el header X-Idempotency-Key: la operación exige una clave de idempotencia',
        );
      }
      return null;
    }

    if (!FORMATO_CLAVE.test(clave)) {
      throw new BadRequestException(
        'X-Idempotency-Key inválida: debe tener entre 8 y 100 caracteres de [A-Za-z0-9._:-]',
      );
    }

    return clave;
  }

  /** Prefija la clave con método, ruta y usuario para evitar colisiones. */
  private construirClaveBase(request: any, idempotencyKey: string): string {
    const metodo = String(request.method ?? '').toUpperCase();
    const ruta = String(request.route?.path ?? request.path ?? '');
    const userId = request.headers?.['x-user-id'] ? String(request.headers['x-user-id']) : '';
    return `idempotency:${metodo}:${ruta}:${userId}:${idempotencyKey}`;
  }

  /** Fail-closed en rutas con clave obligatoria; degradado en el resto. */
  private fallarOSeguir(err: any, requerida: boolean, idempotencyKey: string): void {
    if (requerida) {
      this.logger.error(
        `Idempotencia: Redis no disponible para key ${idempotencyKey} — se rechaza la operación (fail-closed): ${err?.message}`,
      );
      throw new ServiceUnavailableException(
        'No se puede garantizar la idempotencia en este momento (Redis no disponible). Reintente en unos segundos.',
      );
    }
    this.logger.warn(`Idempotencia: Redis no disponible para key ${idempotencyKey}, se continúa en modo degradado: ${err?.message}`);
  }

  private async obtenerCache(key: string): Promise<any | null> {
    const raw = await this.redis.getStrict(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  private async guardarCache(key: string, value: any): Promise<void> {
    await this.redis.set(key, JSON.stringify(value), this.TTL);
  }
}
