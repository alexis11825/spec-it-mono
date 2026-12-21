import { NestFactory, NestApplication } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { JsonLoggerService } from '../ecommerce-enterprise/backend/src/app/common/json-logger.service'; // adjust import if needed
import { AuditInterceptor } from '../ecommerce-enterprise/backend/src/app/audit/audit.interceptor';
import { IdempotencyInterceptor } from '../../apps/ecommerce-enterprise/backend/services/payment-service/src/app/idempotency.interceptor';
import { RedisService } from '../redis/src/redis.service';

/**
 * Bootstrap helper shared across NestJS entry points.
 * Registers common global pipes, interceptors, CORS and Swagger.
 * Usage (in a main.ts):
 *   import { bootstrap } from '@nestjs-bootstrap';
 *   bootstrap(AppModule, 3000);
 */
export async function bootstrap(appModule: any, port: number = 3000) {
  const app = await NestFactory.create(appModule, {
    logger: new JsonLoggerService('Bootstrap'),
  });

  const globalPrefix = 'api/v1';
  app.setGlobalPrefix(globalPrefix);

  app.enableCors({
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:4200'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Audit interceptor
  const auditInterceptor = app.get(AuditInterceptor);
  app.useGlobalInterceptors(auditInterceptor);

  // Idempotency interceptor (requires RedisService)
  const redisService = app.get(RedisService);
  const idempotencyInterceptor = new IdempotencyInterceptor(redisService);
  app.useGlobalInterceptors(idempotencyInterceptor);

  // Swagger
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  const config = new DocumentBuilder()
    .setTitle('Ecommerce Enterprise API')
    .setDescription('API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .addServer(`http://localhost:${port}`)
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(port);
  Logger.log(`🚀 API Gateway en: http://localhost:${port}/${globalPrefix}`);
  Logger.log(`📖 Swagger docs en: http://localhost:${port}/${globalPrefix}/docs`);
}
