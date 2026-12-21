import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { RedisOptions } from 'ioredis';
import CircuitBreaker from 'opossum';

/**
 * Mensaje leído de un Redis Stream vía XREADGROUP.
 */
export interface StreamMessage {
  id: string;
  payload: string;
}

export interface StreamSubscriptionOptions {
  /** Intervalo de polling en ms (default: 1000) */
  pollIntervalMs?: number;
  /** Mensajes leídos por iteración (default: 10) */
  batchSize?: number;
  /** Tiempo de inactividad para reclamar mensajes pendientes (default: 180000) */
  claimIdleMs?: number;
  /** Nombre del consumidor dentro del grupo (default: UUID generado) */
  consumerName?: string;
}

/**
 * Servicio que encapsula la conexión a Redis usando ioredis.
 *
 * Provee:
 * - Pub/Sub clásico (mantenido por compatibilidad, usar Streams para producción)
 * - Redis Streams con consumer groups (recomendado — garantiza persistencia y replay)
 * - get/set para caché e idempotencia
 *
 * Todas las operaciones son resilientes: si Redis no está disponible,
 * los errores se loguean pero no se propagan, permitiendo que los
 * microservicios arranquen y funcionen en modo degradado.
 *
 * Variables de entorno:
 *   REDIS_HOST                — Host de Redis (por defecto: localhost)
 *   REDIS_PORT                — Puerto de Redis (por defecto: 6379)
 *   REDIS_PASSWORD            — Contraseña de Redis (opcional)
 *   REDIS_TLS                 — 'true' para habilitar TLS (por defecto: false)
 *   REDIS_REJECT_UNAUTHORIZED — 'false' para deshabilitar verificación de certificado (solo dev)
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private subscriber: Redis;
  private subscriptions = new Map<string, (message: string) => void>();

  /** Loop IDs de los consumidores de Streams activos */
  private streamLoops: ReturnType<typeof setInterval>[] = [];
  /** Consumer ID único para esta instancia */
  private readonly instanceConsumerId = `consumer-${crypto.randomUUID().slice(0, 8)}`;
  /** Indica si Redis está disponible */
  private available = false;

  /** Circuit breakers para operaciones Redis críticas */
  private readonly cbGet: CircuitBreaker<any, any>;
  private readonly cbSet: CircuitBreaker<any, any>;
  private readonly cbXadd: CircuitBreaker<any, any>;
  private readonly cbPublish: CircuitBreaker<any, any>;
  private readonly cbDel: CircuitBreaker<any, any>;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    const isProduction = this.config.get<string>('NODE_ENV') === 'production';
    const rawPassword = this.config.get<string>('REDIS_PASSWORD', '');
    if (isProduction && !rawPassword) {
      throw new Error('REDIS_PASSWORD es obligatoria en producción');
    }
    const password = rawPassword || undefined;

    const enableTls = this.config.get<string>('REDIS_TLS') === 'true';
    const rejectUnauthorized = this.config.get<string>('REDIS_REJECT_UNAUTHORIZED') !== 'false';

    const tlsOptions = enableTls ? {
      rejectUnauthorized,
      ...(isProduction && !rejectUnauthorized ? (() => {
        throw new Error('REDIS_REJECT_UNAUTHORIZED no puede ser false en producción');
      })() : {}),
    } : undefined;

    if (enableTls && !rejectUnauthorized) {
      this.logger.warn('⚠️ Verificación SSL DESHABILITADA para Redis — no usar en producción');
    }

    const options: RedisOptions = {
      host,
      port,
      password,
      tls: tlsOptions,
      retryStrategy: (times) => Math.min(times * 200, 5000),
    };

    this.client = new Redis(options);
    this.subscriber = new Redis({ ...options, lazyConnect: true, enableReadyCheck: false });

    // Circuit breakers para operaciones Redis
    const cbOpts: CircuitBreaker.Options = {
      timeout: 5000,
      errorThresholdPercentage: 50,
      resetTimeout: 30000,
      volumeThreshold: 5,
    };

    this.cbGet = new CircuitBreaker(
      (key: string) => this.client.get(key),
      { ...cbOpts, name: 'RedisGet' },
    );
    this.cbGet.fallback(() => null);
    this.registrarEventosCB(this.cbGet);

    this.cbSet = new CircuitBreaker(
      (args: { key: string; value: string; ttl?: number }) => {
        if (args.ttl) return this.client.setex(args.key, args.ttl, args.value);
        return this.client.set(args.key, args.value);
      },
      { ...cbOpts, name: 'RedisSet' },
    );
    this.cbSet.fallback(() => { /* silencioso — modo degradado */ });
    this.registrarEventosCB(this.cbSet);

    this.cbXadd = new CircuitBreaker(
      (args: { stream: string; payload: string }) =>
        this.client.xadd(args.stream, 'MAXLEN', '~', 10000, '*', 'payload', args.payload),
      { ...cbOpts, name: 'RedisXadd' },
    );
    this.cbXadd.fallback(() => null);
    this.registrarEventosCB(this.cbXadd);

    this.cbPublish = new CircuitBreaker(
      (args: { channel: string; message: string }) => this.client.publish(args.channel, args.message),
      { ...cbOpts, name: 'RedisPublish' },
    );
    this.cbPublish.fallback(() => { /* silencioso */ });
    this.registrarEventosCB(this.cbPublish);

    this.cbDel = new CircuitBreaker(
      (keys: string[]) => this.client.del(...keys),
      { ...cbOpts, name: 'RedisDel' },
    );
    this.cbDel.fallback(() => { /* silencioso */ });
    this.registrarEventosCB(this.cbDel);
  }

  async onModuleInit() {
    this.client.on('connect', () => {
      this.available = true;
      this.logger.log('Conectado a Redis');
    });
    this.client.on('error', (err) => {
      this.available = false;
      this.logger.error(`Redis error: ${err.message}`);
    });
    this.client.on('close', () => {
      this.available = false;
    });

    this.subscriber.on('message', async (channel: string, message: string) => {
      const callback = this.subscriptions.get(channel);
      if (callback) {
        try {
          callback(message);
        } catch (err: any) {
          this.logger.error(`Error en callback del canal ${channel}: ${err.message}`);
          try {
            await this.client.publish(
              'notification.subscriber_error',
              JSON.stringify({ channel, error: err.message, message: message.substring(0, 500) }),
            );
          } catch {
            this.logger.error('No se pudo publicar evento subscriber_error');
          }
        }
      }
    });

    // Esperar conexión del publisher
    try {
      await this.client.ping();
      this.available = true;
    } catch {
      this.available = false;
      this.logger.warn('No se pudo conectar a Redis — funcionalidad pub/sub deshabilitada. Los servicios arrancarán en modo degradado.');
    }

    // Conectar subscriber sin ready check (evita error "subscriber mode")
    await this.subscriber.connect().catch(() => {
      this.logger.warn('No se pudo conectar subscriber a Redis');
    });

    // Re-suscripción automática tras reconexión de Redis
    this.subscriber.on('reconnecting', () => {
      this.logger.warn('Redis subscriber reconectando — se re-suscribirá a los canales tras la reconexión');
    });
    this.subscriber.on('ready', async () => {
      if (this.subscriptions.size > 0) {
        const channels = Array.from(this.subscriptions.keys());
        this.logger.warn(`Redis subscriber reconectado — re-suscribiendo a ${channels.length} canal(es): ${channels.join(', ')}`);
        try {
          await this.subscriber.subscribe(...channels);
        } catch (err: any) {
          this.logger.error(`Error re-suscribiendo canales tras reconexión: ${err.message}`);
        }
      }
    });
  }

  async onModuleDestroy() {
    // Detener todos los loops de consumidores de Streams
    for (const loopId of this.streamLoops) {
      clearInterval(loopId);
    }
    this.streamLoops = [];

    await this.subscriber.quit().catch(() => {});
    await this.client.quit().catch(() => {});
  }

  /** Indica si Redis está conectado y disponible */
  isAvailable(): boolean {
    return this.available;
  }

  // ─── Pub/Sub clásico (mantenido por compatibilidad) ──────────────────

  /**
   * Publica un mensaje en un canal de Redis (Pub/Sub — fire-and-forget).
   * @deprecated Usar xadd() para producción (garantiza persistencia y replay).
   */
  async publish(channel: string, message: string): Promise<void> {
    try {
      await this.cbPublish.fire({ channel, message });
    } catch (err: any) {
      this.logger.error(`Error publicando en ${channel}: ${err.message}`);
    }
  }

  /**
   * Se suscribe a un canal de Redis (Pub/Sub).
   * @deprecated Usar subscribeStream() para producción.
   */
  async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
    this.subscriptions.set(channel, callback);
    await this.subscriber.subscribe(channel);
    this.logger.log(`Suscrito al canal: ${channel}`);
  }

  /**
   * Se desuscribe de un canal de Redis.
   */
  async unsubscribe(channel: string): Promise<void> {
    this.subscriptions.delete(channel);
    await this.subscriber.unsubscribe(channel);
    this.logger.log(`Desuscrito del canal: ${channel}`);
  }

  // ─── Redis Streams ──────────────────────────────────────────────────

  /**
   * Agrega un mensaje a un Redis Stream.
   * Usa MAXLEN ~10000 para evitar crecimiento infinito.
   * Si Redis no está disponible, loguea el error sin lanzar excepción.
   */
  async xadd(stream: string, payload: string): Promise<string | null> {
    try {
      return await this.cbXadd.fire({ stream, payload }) as string | null;
    } catch (err: any) {
      this.logger.error(`Error xadd en stream ${stream}: ${err.message}`);
      return null;
    }
  }

  /**
   * Crea un consumer group para un stream.
   * Si el stream no existe, lo crea con MKSTREAM.
   * Ignora errores de "group already exists" y otros errores de Redis (modo degradado).
   */
  async createConsumerGroup(stream: string, group: string): Promise<boolean> {
    try {
      await this.client.xgroup('CREATE', stream, group, '0', 'MKSTREAM');
      this.logger.log(`Consumer group "${group}" creado para stream "${stream}"`);
      return true;
    } catch (err: any) {
      if (err.message?.includes('BUSYGROUP')) {
        this.logger.log(`Consumer group "${group}" ya existe para stream "${stream}"`);
        return true;
      }
      this.logger.error(`Error creando consumer group "${group}" para stream "${stream}": ${err.message}`);
      return false;
    }
  }

  /**
   * Lee mensajes de un stream usando XREADGROUP.
   * Solo lee mensajes nuevos (id ">").
   * Retorna array vacío si Redis no está disponible.
   */
  async readGroup(
    stream: string,
    group: string,
    consumer: string,
    count: number = 10,
    blockMs: number = 0,
  ): Promise<StreamMessage[]> {
    try {
      // BLOCK 0 en Redis = bloquear indefinidamente; usar 1ms para no bloquear
      const effectiveBlockMs = blockMs === 0 ? 1 : blockMs;
      const result = await this.client.xreadgroup(
        'GROUP', group, consumer,
        'COUNT', count,
        'BLOCK', effectiveBlockMs,
        'STREAMS', stream,
        '>',
      );

      if (!result) return [];

      const messages: StreamMessage[] = [];
      for (const [, entries] of result as Array<[string, Array<[string, string[]]>]>) {
        for (const [id, fields] of entries) {
          const payloadIndex = fields.indexOf('payload');
          const payload = payloadIndex >= 0 ? fields[payloadIndex + 1] : '';
          messages.push({ id, payload });
        }
      }
      return messages;
    } catch (err: any) {
      if (err.message?.includes('NOGROUP')) {
        this.logger.warn(`Consumer group "${group}" no existe en stream "${stream}" — re-creando...`);
        const created = await this.createConsumerGroup(stream, group);
        if (created) {
          this.logger.log(`Consumer group "${group}" re-creado para stream "${stream}"`);
        }
      } else {
        this.logger.error(`Error readGroup en stream ${stream}: ${err.message}`);
      }
      return [];
    }
  }

  /**
   * Reconoce (ACK) un mensaje procesado en un consumer group.
   */
  async ack(stream: string, group: string, ...ids: string[]): Promise<void> {
    try {
      await this.client.xack(stream, group, ...ids);
    } catch (err: any) {
      this.logger.error(`Error ack en stream ${stream}: ${err.message}`);
    }
  }

  /**
   * Reclama mensajes pendientes (entregados pero no ACK) que excedan minIdleMs.
   * Usa XAUTOCLAIM (Redis 6.2+).
   */
  async claimPending(
    stream: string,
    group: string,
    consumer: string,
    minIdleMs: number = 30000,
    count: number = 10,
  ): Promise<StreamMessage[]> {
    try {
      // XAUTOCLAIM stream group consumer minIdleTime start COUNT count
      const result = await this.client.xautoclaim(stream, group, consumer, minIdleMs, '0-0', 'COUNT', count);

      if (!result) return [];

      // XAUTOCLAIM returns: [nextStartId, [[id, [field, value, ...]], ...]]
      const entries = result[1] as Array<[string, string[]]> | undefined;
      if (!entries || !Array.isArray(entries)) return [];

      const messages: StreamMessage[] = [];
      for (const [id, fields] of entries) {
        if (!id || id === '0-0') continue; // No messages to claim
        const payloadIndex = fields.indexOf('payload');
        const payload = payloadIndex >= 0 ? fields[payloadIndex + 1] : '';
        messages.push({ id, payload });
      }
      return messages;
    } catch (err: any) {
      // XAUTOCLAIM may not exist on older Redis; fall back gracefully
      this.logger.warn(`claimPending (XAUTOCLAIM) en stream ${stream}: ${err.message}`);
      return [];
    }
  }

  /**
   * Obtiene el ID de consumidor único de esta instancia.
   */
  getConsumerId(): string {
    return this.instanceConsumerId;
  }

  /**
   * Suscripción a un Redis Stream con consumer group.
   * Maneja: creación de grupo, polling, ACK, y recuperación de mensajes pendientes.
   *
   * Si Redis no está disponible al inicio, el loop de polling se inicia de todos modos
   * y reintentará automáticamente cuando Redis se recupere (gracias a retryStrategy de ioredis).
   *
   * @param stream Nombre del stream (ej: 'order.created')
   * @param group Nombre del consumer group (ej: 'inventory-service')
   * @param handler Callback que procesa cada mensaje. Se ejecuta en orden.
   * @param options Opciones de configuración del consumer
   */
  async subscribeStream(
    stream: string,
    group: string,
    handler: (message: StreamMessage) => Promise<void>,
    options?: StreamSubscriptionOptions,
  ): Promise<void> {
    const pollIntervalMs = options?.pollIntervalMs ?? 1000;
    const batchSize = options?.batchSize ?? 10;
    const claimIdleMs = options?.claimIdleMs ?? 180000;
    const consumerName = options?.consumerName ?? this.instanceConsumerId;

    // 1. Intentar crear consumer group (si Redis está disponible)
    let groupCreated = await this.createConsumerGroup(stream, group);

    if (!groupCreated) {
      this.logger.warn(
        `No se pudo crear consumer group "${group}" para stream "${stream}" — ` +
        `se iniciará polling y se reintentará cuando Redis esté disponible`,
      );
    }

    this.logger.log(
      `Stream subscriber activo: stream="${stream}", group="${group}", consumer="${consumerName}"`,
    );

    // 2. Reclamar mensajes pendientes de consumidores caídos
    if (groupCreated) {
      const pending = await this.claimPending(stream, group, consumerName, claimIdleMs, batchSize);
      for (const msg of pending) {
        try {
          await handler(msg);
          await this.ack(stream, group, msg.id);
        } catch (err: any) {
          // Detectar poison message (JSON malformado) y enviar a DLQ
          if (this.isJsonParseError(err) || this.isJsonParsePayloadError(msg.payload)) {
            this.logger.error(`Poison message detectado (JSON malformado) en mensaje pendiente ${msg.id} de stream ${stream}: ${err.message}`);
            await this.ack(stream, group, msg.id);
            await this.sendToDlq(stream, msg, err.message);
          } else {
            this.logger.error(`Error procesando mensaje pendiente ${msg.id} de stream ${stream}: ${err.message}`);
          }
        }
      }
    }

    // 3. Iniciar loop de polling — se reintenta automáticamente si Redis no está disponible
    let skipLogUntil = 0;
    const loopId = setInterval(async () => {
      try {
        if (!this.available) {
          // Loguear cada 60 iteraciones (~1 min) para no inundar
          if (Date.now() > skipLogUntil) {
            this.logger.warn(`[StreamPoll] Redis no disponible, esperando para stream "${stream}"`);
            skipLogUntil = Date.now() + 60000;
          }
          return;
        }

        // Re-crear consumer group si fue destruido
        if (!groupCreated) {
          const recreated = await this.createConsumerGroup(stream, group);
          if (recreated) {
            this.logger.log(`Consumer group "${group}" re-creado para stream "${stream}" tras recuperación de Redis`);
          }
        }

        const messages = await this.readGroup(stream, group, consumerName, batchSize, 0);
        if (messages.length > 0) {
          this.logger.log(`[StreamPoll] ${messages.length} mensaje(s) leído(s) de stream "${stream}"`);
        }
        for (const msg of messages) {
          try {
            await handler(msg);
            await this.ack(stream, group, msg.id);
          } catch (err: any) {
            // Detectar poison message (JSON malformado) y enviar a DLQ
            if (this.isJsonParseError(err) || this.isJsonParsePayloadError(msg.payload)) {
              this.logger.error(`Poison message detectado (JSON malformado) en mensaje ${msg.id} de stream ${stream}: ${err.message}`);
              await this.ack(stream, group, msg.id);
              await this.sendToDlq(stream, msg, err.message);
            } else {
              this.logger.error(`Error procesando mensaje ${msg.id} de stream ${stream}: ${err.message}`);
              // No ACK → mensaje permanece pendiente y será reclamado después
            }
          }
        }
      } catch (err: any) {
        this.logger.error(`Error en loop de stream ${stream}: ${err.message} [available=${this.available}]`);
      }
    }, pollIntervalMs);

    this.streamLoops.push(loopId);
  }

  // ─── Caché / Idempotencia ──────────────────────────────────────────

  /**
   * Obtiene un valor por clave (para caché e idempotencia).
   * Retorna null si Redis no está disponible o el circuit breaker está abierto.
   */
  async get(key: string): Promise<string | null> {
    try {
      return await this.cbGet.fire(key) as string | null;
    } catch (err: any) {
      this.logger.error(`Error get ${key}: ${err.message}`);
      return null;
    }
  }

  /**
   * Establece un valor con TTL opcional en segundos.
   * No lanza error si Redis no está disponible (modo degradado silencioso).
   */
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    try {
      await this.cbSet.fire({ key, value, ttl: ttlSeconds });
    } catch (err: any) {
      this.logger.error(`Error set ${key}: ${err.message}`);
    }
  }

  /**
   * SET atómico con NX + TTL (lock distribuido).
   * Retorna true si adquirió el lock (la clave no existía), false en caso contrario.
   *
   * A diferencia de get()+set(), esta operación es atómica en Redis, por lo que
   * dos procesos concurrentes no pueden adquirir el mismo lock a la vez.
   *
   * Modo degradado: si Redis no está disponible retorna true (fail-open) para no
   * bloquear el flujo, consistente con el resto de operaciones de este servicio.
   */
  async setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    try {
      const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
      return result === 'OK';
    } catch (err: any) {
      this.logger.error(`Error setNx ${key}: ${err.message}`);
      return true;
    }
  }

  /**
   * Versión estricta de `get`: propaga el error si Redis no responde.
   *
   * La usan los flujos que deben fallar cerrado (idempotencia obligatoria):
   * `get()` devuelve null tanto si la clave no existe como si Redis falló, y
   * esa ambigüedad no sirve para decidir si se puede procesar un cobro.
   */
  async getStrict(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  /**
   * Versión estricta de `setNx`: propaga el error en lugar de asumir que el
   * lock se adquirió. `true` = lock adquirido, `false` = ya estaba tomado.
   */
  async setNxStrict(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  /**
   * Elimina una o más claves (con circuit breaker).
   */
  async del(...keys: string[]): Promise<void> {
    try {
      if (keys.length > 0) {
        await this.cbDel.fire(keys);
      }
    } catch (err: any) {
      this.logger.error(`Error del: ${err.message}`);
    }
  }

  /**
   * Verifica si una clave existe.
   */
  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (err: any) {
      this.logger.error(`Error exists ${key}: ${err.message}`);
      return false;
    }
  }

  /**
   * Obtiene claves que coinciden con un patrón usando SCAN (no bloquea Redis).
   * Reemplaza el uso de KEYS que es O(N) y bloqueante.
   */
  async keys(pattern: string): Promise<string[]> {
    try {
      const result: string[] = [];
      let cursor = '0';
      do {
        const [nextCursor, batch] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        result.push(...batch);
      } while (cursor !== '0');
      return result;
    } catch (err: any) {
      this.logger.error(`Error keys ${pattern}: ${err.message}`);
      return [];
    }
  }

  // ─── Circuit Breaker helpers ──────────────────────────────────────

  /** Detecta si un error fue causado por JSON.parse() fallido */
  private isJsonParseError(err: any): boolean {
    return err instanceof SyntaxError || (err.message && /unexpected token|unexpected end|is not valid json/i.test(err.message));
  }

  /** Intenta parsear el payload y retorna true si el JSON es inválido */
  private isJsonParsePayloadError(payload: string): boolean {
    if (!payload) return false;
    try {
      JSON.parse(payload);
      return false;
    } catch {
      return true;
    }
  }

  /** Envía un mensaje envenenado al stream DLQ ({stream}:dlq) con info del error */
  private async sendToDlq(stream: string, msg: StreamMessage, errorMessage: string): Promise<void> {
    try {
      const dlqStream = `${stream}:dlq`;
      await this.client.xadd(
        dlqStream,
        'MAXLEN', '~', 10000,
        '*',
        'originalId', msg.id,
        'payload', msg.payload,
        'error', errorMessage,
      );
      this.logger.warn(`Mensaje ${msg.id} enviado a DLQ: ${dlqStream}`);
    } catch (dlqErr: any) {
      this.logger.error(`No se pudo enviar mensaje ${msg.id} a DLQ de stream ${stream}: ${dlqErr.message}`);
    }
  }

  /** Registra listeners de eventos del circuit breaker para logging */
  private registrarEventosCB(cb: CircuitBreaker<any, any>) {
    cb.on('open', () => this.logger.warn(`Circuit Breaker Redis [${cb.name}] ABIERTO`));
    cb.on('halfOpen', () => this.logger.log(`Circuit Breaker Redis [${cb.name}] MEDIO-ABIERTO`));
    cb.on('close', () => this.logger.log(`Circuit Breaker Redis [${cb.name}] CERRADO`));
    cb.on('fallback', () => this.logger.warn(`Circuit Breaker Redis [${cb.name}] usando FALLBACK`));
  }

  /** Retorna el estado de los circuit breakers de Redis (para health checks) */
  getBreakerStatus(): Record<string, string> {
    return {
      get: this.cbGet.opened ? 'open' : 'closed',
      set: this.cbSet.opened ? 'open' : 'closed',
      xadd: this.cbXadd.opened ? 'open' : 'closed',
      publish: this.cbPublish.opened ? 'open' : 'closed',
      del: this.cbDel.opened ? 'open' : 'closed',
    };
  }
}
