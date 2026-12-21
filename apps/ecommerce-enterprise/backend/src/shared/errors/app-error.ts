import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Clase base para errores de aplicación.
 * Centraliza el mensaje y el código HTTP para que los
 * filtros de excepción puedan formatear la respuesta
 * de forma consistente.
 *
 * Uso:
 *   throw new AppError('ID de producto inválido', HttpStatus.BAD_REQUEST);
 */
export class AppError extends HttpException {
  /** Información opcional incluida en el cuerpo de la respuesta */
  public readonly meta?: Record<string, unknown>;

  constructor(message: string, statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR, meta?: Record<string, unknown>) {
    super(
      {
        statusCode,
        message,
        error: HttpStatus[statusCode] || 'Error',
        ...(meta && { meta }),
      },
      statusCode,
    );
    this.name = 'AppError';
    this.meta = meta;
  }
}
