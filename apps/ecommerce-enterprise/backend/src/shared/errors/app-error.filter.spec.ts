import { ArgumentsHost, Logger } from '@nestjs/common';
import { AppErrorFilter } from './app-error.filter';
import { AppError } from './app-error';

describe('AppErrorFilter', () => {
  let filter: AppErrorFilter;
  let mockResponse: any;
  let mockHost: ArgumentsHost;

  beforeEach(() => {
    // 1. Instanciar el filtro
    filter = new AppErrorFilter();

    // 2. Crear un mock de la respuesta de Express
    mockResponse = {
      status: jest.fn().mockReturnThis(), // mockReturnThis permite encadenar .status().json()
      json: jest.fn(),
    };

    // 3. Crear un mock del ArgumentsHost
    mockHost = {
      switchToHttp: jest.fn().mockReturnValue({
        getResponse: jest.fn().mockReturnValue(mockResponse),
      }),
    } as any;

    // 4. Silenciar los logs en la consola durante las pruebas para no ensuciar la terminal
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    // Restaurar los mocks de Logger después de cada test
    jest.restoreAllMocks();
  });

  it('debe estar definido', () => {
    expect(filter).toBeDefined();
  });

  it('debe responder con el status y el body correcto cuando se lanza un AppError', () => {
    // Arrange
    const status = 404;
    const message = 'Recurso no encontrado';
    const errorResponse = { statusCode: status, message: message, error: 'Not Found' };

    const exception = new AppError(message, status, errorResponse);

    // Act
    filter.catch(exception, mockHost);

    // Assert
    expect(mockHost.switchToHttp).toHaveBeenCalled();
    expect(mockResponse.status).toHaveBeenCalledWith(status);

    // AppError merges meta into the response body
    const expectedBody = {
      statusCode: status,
      message,
      error: 'NOT_FOUND',
      meta: errorResponse,
    };
    expect(mockResponse.json).toHaveBeenCalledWith(expectedBody);
  });

  it('debe registrar una advertencia (warn) en el logger con la información del error', () => {
    // Arrange
    const status = 400;
    const message = 'Datos inválidos';
    const exception = new AppError(message, status);

    // Espiamos el logger directamente en la instancia del filtro
    const loggerSpy = jest.spyOn(filter['logger'], 'warn');

    // Act
    filter.catch(exception, mockHost);

    // Assert
    expect(loggerSpy).toHaveBeenCalledTimes(1);
    // Comprobamos que el log contiene el status y el mensaje
    expect(loggerSpy).toHaveBeenCalledWith(`AppError [${status}]: ${message}`);
  });

  it('debe manejar correctamente diferentes códigos de estado HTTP', () => {
    // Arrange
    const status = 403;
    const message = 'Acceso denegado';
    const meta = { message: 'Forbidden' };
    const exception = new AppError(message, status, meta);

    // Act
    filter.catch(exception, mockHost);

    // Assert
    expect(mockResponse.status).toHaveBeenCalledWith(403);
    const expectedBody = {
      statusCode: 403,
      message,
      error: 'FORBIDDEN',
      meta,
    };
    expect(mockResponse.json).toHaveBeenCalledWith(expectedBody);
  });
});