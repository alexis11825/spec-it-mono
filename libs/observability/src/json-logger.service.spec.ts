import { JsonLoggerService } from './json-logger.service';

// Mockeamos require para simular AsyncLocalStorage y OpenTelemetry
jest.mock('./correlation-async-local', () => ({
  asyncLocalStorage: {
    getStore: jest.fn(() => ({ correlation_id: 'corr-123' })),
  },
}), { virtual: true });

jest.mock('@opentelemetry/api', () => ({
  trace: {
    getSpan: jest.fn(() => ({
      spanContext: () => ({ traceId: 'trace-456' }),
    })),
  },
  context: {
    active: jest.fn(() => ({})), // Falsy para probar el path sin trace
  },
}), { virtual: true });

describe('JsonLoggerService', () => {
  let service: JsonLoggerService;
  let stdoutSpy: jest.SpyInstance;
  let stderrSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.SERVICE_NAME = 'test-service';
    service = new JsonLoggerService('TestContext');
    stdoutSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderrSpy = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('emite logs info a stdout con colores', () => {
    service.log('Hola Mundo');
    expect(stdoutSpy).toHaveBeenCalled();
    const output = stdoutSpy.mock.calls[0][0];
    expect(output).toContain('"mensaje":"Hola Mundo"');
    expect(output).toContain('"contexto":"TestContext"');
    expect(output).toContain('"servicio":"test-service"');
    expect(output).toContain('\x1B[32m'); // Color verde para info
  });

  it('emite logs error a stderr', () => {
    service.error('Algo falló', 'stack-trace');
    expect(stderrSpy).toHaveBeenCalled();
    const output = stderrSpy.mock.calls[0][0];
    expect(output).toContain('"mensaje":"Algo falló"');
    expect(output).toContain('"trace":"stack-trace"');
    expect(output).toContain('\x1B[31m'); // Color rojo para error
  });

  it('objeta mensajes a JSON si no son strings', () => {
    service.log({ key: 'value' });
    const output = stdoutSpy.mock.calls[0][0];
    expect(output).toContain('"mensaje":"{\\"key\\":\\"value\\"}"');
  });

  it('respeta NO_COLOR si está definido', () => {
    // Nx arranca Jest con FORCE_COLOR=1; este caso verifica NO_COLOR sin esa
    // interferencia y restaura el valor original al terminar.
    const forceColorPrevio = process.env.FORCE_COLOR;
    delete process.env.FORCE_COLOR;
    process.env.NO_COLOR = '1';
    service.log('Sin color');
    const output = stdoutSpy.mock.calls[0][0];
    expect(output).not.toContain('\x1B[32m');
    delete process.env.NO_COLOR;
    if (forceColorPrevio !== undefined) process.env.FORCE_COLOR = forceColorPrevio;
  });
});