/**
 * Payment Service entry point.
 *
 * Sets up the NestJS application, Swagger UI, CORS, global validation pipe,
 * idempotency interceptor (Redis‑backed), health endpoint, and starts the
 * service on the configured port (default 3003).
 */
import '@project/observability/otel-setup';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { inject } from 'win-ca';
import { AppModule } from './app/app.module';

inject();
import { IdempotencyInterceptor } from './app/idempotency.interceptor';
import { RedisService } from '@project/redis';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { TypeOrmExceptionFilter } from '@project/db';
import { JsonLoggerService, CorrelationIdMiddleware } from '@project/observability';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new JsonLoggerService('Bootstrap'),
  });

  app.use(new CorrelationIdMiddleware().use.bind(new CorrelationIdMiddleware()));

  // Filtro global para errores TypeORM/PostgreSQL
  app.useGlobalFilters(new TypeOrmExceptionFilter());
  // Swagger: nunca expuesto en producción salvo flag explícito
  if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Payment Service API')
      .setDescription('API documentation for Payment Service')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('payment')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  const globalPrefix = 'api/v1';
  app.setGlobalPrefix(globalPrefix, { exclude: ['health', 'health/readiness', 'metrics'] });

  // CORS
  const corsOrigins = process.env.CORS_ORIGINS?.split(',').map(o => o.trim()).filter(Boolean);
  if (process.env.NODE_ENV === 'production' && (!corsOrigins || corsOrigins.length === 0)) {
    throw new Error('CORS_ORIGINS es obligatorio en producción');
  }
  app.enableCors({
    origin: corsOrigins?.length ? corsOrigins : ['http://localhost:4200'],
    credentials: true,
  });

  // ValidationPipe global
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Idempotencia
  const redisService = app.get(RedisService);
  app.useGlobalInterceptors(new IdempotencyInterceptor(redisService));

  const port = process.env.PORT || 3003;
  await app.listen(port);
  Logger.log(`🚀 Payment Service en: http://localhost:${port}/${globalPrefix}`);
}

bootstrap();
