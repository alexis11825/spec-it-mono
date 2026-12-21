import '@project/observability/otel-setup';

// Bloquear configuración insegura que deshabilita verificación SSL globalmente
if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '⚠️ FATAL: NODE_TLS_REJECT_UNAUTHORIZED=0 está configurado en producción. ' +
      'Esto deshabilita TODA la verificación SSL/TLS. Elimine esta variable inmediatamente.',
    );
  }
  console.warn(
    '⚠️ ADVERTENCIA: NODE_TLS_REJECT_UNAUTHORIZED=0 deshabilita la verificación SSL. ' +
    'Solo use esto en desarrollo local. NUNCA en producción.',
  );
}

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app/app.module';
import { TypeOrmExceptionFilter } from '@project/db';
import { JsonLoggerService, CorrelationIdMiddleware } from '@project/observability';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new JsonLoggerService('Bootstrap'),
  });
  const logger = new Logger('Bootstrap');

  app.use(cookieParser());

  // Correlation ID middleware
  app.use(new CorrelationIdMiddleware().use.bind(new CorrelationIdMiddleware()));

  // Filtro global para errores TypeORM/PostgreSQL
  app.useGlobalFilters(new TypeOrmExceptionFilter());

  // Validación global de DTOs: whitelist descarta campos no declarados,
  // forbidNonWhitelisted rechaza payloads con campos extra
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // CORS habilitado para los orígenes configurados
  const corsOrigins = process.env.CORS_ORIGINS?.split(',').map(o => o.trim()).filter(Boolean);
  if (process.env.NODE_ENV === 'production' && (!corsOrigins || corsOrigins.length === 0)) {
    throw new Error('CORS_ORIGINS es obligatorio en producción. Ej: CORS_ORIGINS=https://midominio.com,https://app.midominio.com');
  }
  app.enableCors({
    origin: corsOrigins?.length ? corsOrigins : ['http://localhost:4200'],
    credentials: true,
  });
  const globalPrefix = 'api/v1';
  // Excluir /health del prefijo global para que el endpoint de HealthModule
  // sea accesible en /health (no /api/v1/health) — requerido por Docker healthcheck
  app.setGlobalPrefix(globalPrefix, { exclude: ['health', 'health/readiness', 'metrics'] });

  // Swagger: nunca expuesto en producción salvo flag explícito
  if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Ecommerce Backend API')
      .setDescription('API documentation for Ecommerce Backend')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('ecommerce')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  logger.log(`🚀 Backend listening on http://localhost:${port}/${globalPrefix}`);
}
bootstrap();
