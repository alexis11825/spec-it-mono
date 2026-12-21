import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

/**
 * Filtro global que captura errores de TypeORM/PostgreSQL
 * y los convierte en respuestas HTTP apropiadas.
 *
 * Códigos PostgreSQL comunes:
 *   23505 — unique_violation (duplicado)
 *   23503 — foreign_key_violation (referencia inexistente)
 *   23502 — not_null_violation (campo requerido nulo)
 *   22001 — string_data_right_truncation (texto demasiado largo)
 *   40001 — serialization_failure (concurrencia)
 *
 * También captura OptimisticLockVersionMismatch de TypeORM
 * (lanzado cuando `@VersionColumn` detecta un conflicto).
 */
@Catch(QueryFailedError)
export class TypeOrmExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(TypeOrmExceptionFilter.name);

  catch(exception: QueryFailedError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const driverError = exception.driverError as any;
    const code = driverError?.code as string;
    const detail = driverError?.detail as string;

    this.logger.error(`TypeORM Error [${code}]: ${detail || exception.message}`);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Error interno de base de datos';

    switch (code) {
      case '23505': // unique_violation
        status = HttpStatus.CONFLICT;
        message = detail
          ? `Ya existe un registro con: ${detail.replace('Key ', '').replace('=', ' =')}`
          : 'El registro ya existe (violación de unicidad)';
        break;
      case '23503': // foreign_key_violation
        status = HttpStatus.CONFLICT;
        message = detail
          ? `Referencia inválida: ${detail.replace('Key ', '').replace('=', ' =')}`
          : 'Referencia a un registro que no existe';
        break;
      case '23502': // not_null_violation
        status = HttpStatus.BAD_REQUEST;
        message = `Campo requerido faltante: ${driverError?.column || 'desconocido'}`;
        break;
      case '22001': // string_data_right_truncation
        status = HttpStatus.BAD_REQUEST;
        message = 'Uno de los campos excede la longitud máxima permitida';
        break;
      case '40001': // serialization_failure
        status = HttpStatus.CONFLICT;
        message = 'Conflicto de concurrencia — intente nuevamente';
        break;
    }

    // Detectar optimistic lock version mismatch por el mensaje
    if (
      exception.message?.includes('version') &&
      exception.message?.includes('mismatch')
    ) {
      status = HttpStatus.CONFLICT;
      message = 'Conflicto de versión — el registro fue modificado por otro proceso';
    }

    response.status(status).json({
      statusCode: status,
      message,
      error: HttpStatus[status],
      ...(process.env.NODE_ENV !== 'production' && { detail }),
    });
  }
}
