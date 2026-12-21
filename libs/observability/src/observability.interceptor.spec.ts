import { Test } from '@nestjs/testing';
import { ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { ObservabilityInterceptor } from './observability.interceptor';
import { CORRELATION_ID_CTX } from './correlation-id.middleware';

describe('ObservabilityInterceptor', () => {
  let interceptor: ObservabilityInterceptor;
  let loggerSpy: jest.SpyInstance;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [ObservabilityInterceptor],
    }).compile();

    interceptor = moduleRef.get<ObservabilityInterceptor>(ObservabilityInterceptor);
    loggerSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  function createMockContext(method: string, url: string, statusCode: number) {
    const mockRequest: any = {
      method,
      url,
      res: {
        locals: { [CORRELATION_ID_CTX]: 'test-correlation-id' },
        statusCode,
      },
    };
    return {
      switchToHttp: () => ({
        getRequest: () => mockRequest,
      }),
    } as ExecutionContext;
  }

  it('debería loguear correctamente en una petición exitosa', (done) => {
    const context = createMockContext('GET', '/test', 200);
    const next: CallHandler = { handle: () => of({ data: 'ok' }) };

    interceptor.intercept(context, next).subscribe({
      next: (val) => {
        expect(val).toEqual({ data: 'ok' });
      },
      complete: () => {
        expect(loggerSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            correlationId: 'test-correlation-id',
            method: 'GET',
            url: '/test',
            statusCode: 200,
          }),
        );
        done();
      },
    });
  });

  it('debería loguear un error si el handler falla', (done) => {
    const context = createMockContext('POST', '/fail', 500);
    const error = new Error('Test Error');
    (error as any).status = 500;
    const next: CallHandler = { handle: () => throwError(() => error) };

    const errorSpy = jest.spyOn(Logger.prototype, 'error');

    interceptor.intercept(context, next).subscribe({
      error: (err) => {
        expect(err).toBe(error);
        expect(errorSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            correlationId: 'test-correlation-id',
            method: 'POST',
            url: '/fail',
            statusCode: 500,
            error: 'Test Error',
          }),
        );
        done();
      },
    });
  });
});