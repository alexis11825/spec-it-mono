/**
 * Notification Service entry point.
 *
 * Sets up the NestJS application, Swagger UI, global validation pipe,
 * health endpoint, and starts the service on the configured port (default 3005).
 */
import '@project/observability/otel-setup';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import { TypeOrmExceptionFilter } from '@project/db';
import { JsonLoggerService, CorrelationIdMiddleware } from '@project/observability';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new JsonLoggerService('Bootstrap'),
  });
  const globalPrefix = 'api/v1';
  app.setGlobalPrefix(globalPrefix, { exclude: ['health', 'health/readiness', 'metrics'] });

  // CORS — orígenes configurados por variable de entorno
  const corsOrigins = process.env.CORS_ORIGINS?.split(',').map(o => o.trim()).filter(Boolean);
  if (process.env.NODE_ENV === 'production' && (!corsOrigins || corsOrigins.length === 0)) {
    throw new Error('CORS_ORIGINS es obligatorio en producción');
  }
  app.enableCors({
    origin: corsOrigins?.length ? corsOrigins : ['http://localhost:4200'],
    credentials: true,
  });

  app.use(new CorrelationIdMiddleware().use.bind(new CorrelationIdMiddleware()));

  // Filtro global para errores TypeORM/PostgreSQL
  app.useGlobalFilters(new TypeOrmExceptionFilter());

  // Swagger: nunca expuesto en producción salvo flag explícito
  if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Notification Service API')
      .setDescription('API documentation for Notification Service')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('notification')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const port = process.env.PORT || 3005;
  await app.listen(port);
  Logger.log(`🚀 Notification Service en: http://localhost:${port}/${globalPrefix}`);
}

bootstrap();
