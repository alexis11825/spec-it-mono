import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { TypeOrmExceptionFilter } from './typeorm-exception.filter';

describe('TypeOrmExceptionFilter', () => {
  let filter: TypeOrmExceptionFilter;
  let mockResponse: any;
  let mockHost: ArgumentsHost;

  beforeEach(() => {
    filter = new TypeOrmExceptionFilter();
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockHost = {
      switchToHttp: () => ({
        getResponse: () => mockResponse,
      }),
    } as any;
  });

  const createDbError = (code: string, detail?: string, message = 'Query failed'): QueryFailedError => {
    const err = new QueryFailedError('query', [], new Error('Driver error'));
    (err as any).driverError = { code, detail, column: 'test_column' };
    (err as any).message = message;
    return err;
  };

  it('maneja unique_violation (23505)', () => {
    filter.catch(createDbError('23505', 'Key (id)=(1) already exists'), mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(mockResponse.json).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: HttpStatus.CONFLICT,
      message: expect.stringContaining('Ya existe un registro con'),
    }));
  });

  it('maneja foreign_key_violation (23503)', () => {
    filter.catch(createDbError('23503', 'Key (user_id)=(1) is not present'), mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(mockResponse.json).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringContaining('Referencia inválida'),
    }));
  });

  it('maneja not_null_violation (23502)', () => {
    filter.catch(createDbError('23502'), mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(mockResponse.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Campo requerido faltante: test_column',
    }));
  });

  it('maneja string_data_right_truncation (22001)', () => {
    filter.catch(createDbError('22001'), mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
  });

  it('maneja serialization_failure (40001)', () => {
    filter.catch(createDbError('40001'), mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
  });

  it('maneja optimistic lock version mismatch', () => {
    const err = createDbError('Unknown', undefined, 'The optimistic lock version mismatch');
    filter.catch(err, mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(mockResponse.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Conflicto de versión — el registro fue modificado por otro proceso',
    }));
  });

  it('maneja errores desconocidos como Error Interno del Servidor', () => {
    filter.catch(createDbError('99999'), mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
  });
});