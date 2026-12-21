/**
 * Order Service entry point.
 *
 * Configures the NestJS application, loads environment variables, sets up CORS,
 * global prefix, Swagger UI, validation pipe, health endpoint, and starts the
 * service on the configured port (default 3002).
 */
import '@project/observability/otel-setup';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import { TypeOrmExceptionFilter } from '@project/db';
import { JsonLoggerService, CorrelationIdMiddleware } from '@project/observability';
import { RedisService } from '@project/redis';
import { IdempotencyInterceptor } from './app/idempotency.interceptor';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new JsonLoggerService('Bootstrap'),
  });
  const globalPrefix = 'api/v1';
  app.setGlobalPrefix(globalPrefix, { exclude: ['health', 'health/readiness', 'metrics'] });

  app.use(new CorrelationIdMiddleware().use.bind(new CorrelationIdMiddleware()));

  // CORS — orígenes configurados por variable de entorno
  const corsOrigins = process.env.CORS_ORIGINS?.split(',').map(o => o.trim()).filter(Boolean);
  if (process.env.NODE_ENV === 'production' && (!corsOrigins || corsOrigins.length === 0)) {
    throw new Error('CORS_ORIGINS es obligatorio en producción');
  }
  app.enableCors({
    origin: corsOrigins?.length ? corsOrigins : ['http://localhost:4200'],
    credentials: true,
  });

  // Filtro global para errores TypeORM/PostgreSQL
  app.useGlobalFilters(new TypeOrmExceptionFilter());

  // Swagger: nunca expuesto en producción salvo flag explícito
  if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Order Service API')
      .setDescription('API documentation for Order Service')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('order')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  // ValidationPipe global
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Idempotencia: la allowlist vive en los handlers (@RequiereIdempotencia).
  // Registrar aquí (y no por controlador) evita dos instancias del interceptor
  // disputándose el mismo lock en Redis.
  const redisService = app.get(RedisService);
  app.useGlobalInterceptors(new IdempotencyInterceptor(redisService));

  const port = Number(process.env.PORT) || 3002;
  await app.listen(port);
  Logger.log(`🚀 Order Service en: http://localhost:${port}/${globalPrefix}`);
}

bootstrap();
