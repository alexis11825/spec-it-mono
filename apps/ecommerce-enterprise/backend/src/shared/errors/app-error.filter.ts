import { ExceptionFilter, Catch, ArgumentsHost, Logger } from '@nestjs/common';
import { Response } from 'express';
import { AppError } from './app-error';

/**
 * Filtro global que captura errores AppError
 * y los convierte en respuestas HTTP consistentes.
 */
@Catch(AppError)
export class AppErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(AppErrorFilter.name);

  catch(exception: AppError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const body = exception.getResponse();

    this.logger.warn(`AppError [${exception.getStatus()}]: ${exception.message}`);

    response.status(exception.getStatus()).json(body);
  }
}
