import { Module, Logger } from '@nestjs/common';
import { EnzonaService } from './enzona.service';
import { EnzonaMockService } from './enzona-mock.service';

/** Lee la variable de entorno ENZONA_MOCK una sola vez al cargar el módulo. */
const ENZONA_MOCK = process.env.ENZONA_MOCK === 'true';

/**
 * Provider factory que inyecta `EnzonaMockService` o `EnzonaService`
 * bajo el token `'ENZONA_SERVICE'` según el valor de `ENZONA_MOCK`.
 *
 * - `ENZONA_MOCK=true`  → simula la pasarela de pagos sin credenciales.
 * - `ENZONA_MOCK=false` → usa la API real de EnZona (requiere credenciales).
 */
const ENZONA_PROVIDER = {
  provide: 'ENZONA_SERVICE',
  useFactory: () => {
    const logger = new Logger('EnzonaModule');
    if (ENZONA_MOCK) {
      logger.log('🔧 ENZONA_MOCK=true — usando EnzonaMockService');
      return new EnzonaMockService();
    }
    logger.log('✅ ENZONA_MOCK=false — usando EnzonaService real');
    return new EnzonaService();
  },
};

/**
 * Módulo NestJS que provee el servicio de integración con EnZona.
 *
 * Exporta el token `'ENZONA_SERVICE'` que debe inyectarse con
 * `@Inject('ENZONA_SERVICE')` en lugar de referenciar directamente
 * `EnzonaService` o `EnzonaMockService`. Esto permite alternar
 * entre simulación y API real cambiando solo la variable `ENZONA_MOCK`
 * en el `.env`, sin modificar código.
 *
 * También exporta ambas clases concretas para casos donde se necesite
 * referencia directa (tests, configuración avanzada).
 */
@Module({
  providers: [ENZONA_PROVIDER, EnzonaService, EnzonaMockService],
  exports: [ENZONA_PROVIDER, EnzonaService, EnzonaMockService],
})
export class EnzonaModule {}
