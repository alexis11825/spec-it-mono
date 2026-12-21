import { JsonLoggerService } from './json-logger.service';

// ── Helpers ──────────────────────────────────────────────────────────

function stripAnsi(str: string): string {
  const esc = String.fromCharCode(27);
  return str.replace(new RegExp(`${esc}\\[[0-9;]*m`, 'g'), '');
}

function captureStream(stream: NodeJS.WriteStream): string[] {
  const output: string[] = [];
  const originalWrite = stream.write.bind(stream);
  stream.write = jest.fn((chunk: any) => {
    output.push(String(chunk));
    return true;
  }) as any;
  return output;
}

function restoreStream(stream: NodeJS.WriteStream, originalWrite: (...args: any[]) => boolean) {
  stream.write = originalWrite;
}

// ── Tests ────────────────────────────────────────────────────────────

describe('JsonLoggerService', () => {
  let service: JsonLoggerService;
  let stdoutOutput: string[];
  let stderrOutput: string[];
  let originalStdoutWrite: (...args: any[]) => boolean;
  let originalStderrWrite: (...args: any[]) => boolean;

  beforeEach(() => {
    service = new JsonLoggerService('TestContext');
    originalStdoutWrite = process.stdout.write.bind(process.stdout);
    originalStderrWrite = process.stderr.write.bind(process.stderr);
    stdoutOutput = captureStream(process.stdout);
    stderrOutput = captureStream(process.stderr);
  });

  afterEach(() => {
    restoreStream(process.stdout, originalStdoutWrite);
    restoreStream(process.stderr, originalStderrWrite);
    delete process.env.NO_COLOR;
    delete process.env.FORCE_COLOR;
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  // ── log (info) ───────────────────────────────────────────────

  describe('log', () => {
    it('debe emitir entrada JSON con nivel "info" a stdout', () => {
      service.log('mensaje de prueba');

      expect(stdoutOutput.length).toBe(1);
      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.nivel).toContain('info');
      expect(parsed.mensaje).toBe('mensaje de prueba');
    });

    it('debe usar el contexto del constructor si no se proporciona', () => {
      service.log('test');

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.contexto).toBe('TestContext');
    });

    it('debe usar el contexto proporcionado sobre el del constructor', () => {
      service.log('test', 'OtroContexto');

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.contexto).toBe('OtroContexto');
    });

    it('debe incluir timestamp ISO', () => {
      const before = new Date().toISOString();
      service.log('test');
      const after = new Date().toISOString();

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.timestamp >= before).toBe(true);
      expect(parsed.timestamp <= after).toBe(true);
    });

    it('debe serializar objeto como JSON en el campo mensaje', () => {
      service.log({ key: 'value', num: 42 });

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.mensaje).toBe('{"key":"value","num":42}');
    });
  });

  // ── error ────────────────────────────────────────────────────

  describe('error', () => {
    it('debe emitir entrada JSON con nivel "error" a stderr', () => {
      service.error('algo falló');

      expect(stderrOutput.length).toBe(1);
      const parsed = JSON.parse(stripAnsi(stderrOutput[0]));
      expect(parsed.nivel).toContain('error');
      expect(parsed.mensaje).toBe('algo falló');
    });

    it('debe incluir trace si se proporciona', () => {
      service.error('error con trace', 'stack trace here');

      const parsed = JSON.parse(stripAnsi(stderrOutput[0]));
      expect(parsed.trace).toBe('stack trace here');
    });

    it('no debe incluir trace si no se proporciona', () => {
      service.error('error sin trace');

      const parsed = JSON.parse(stripAnsi(stderrOutput[0]));
      expect(parsed.trace).toBeUndefined();
    });
  });

  // ── warn ─────────────────────────────────────────────────────

  describe('warn', () => {
    it('debe emitir entrada JSON con nivel "warn" a stdout', () => {
      service.warn('atención');

      expect(stdoutOutput.length).toBe(1);
      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.nivel).toContain('warn');
      expect(parsed.mensaje).toBe('atención');
    });
  });

  // ── debug ────────────────────────────────────────────────────

  describe('debug', () => {
    it('debe emitir entrada JSON con nivel "debug" a stdout', () => {
      service.debug('depuración');

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.nivel).toContain('debug');
      expect(parsed.mensaje).toBe('depuración');
    });
  });

  // ── verbose ──────────────────────────────────────────────────

  describe('verbose', () => {
    it('debe emitir entrada JSON con nivel "verbose" a stdout', () => {
      service.verbose('detallado');

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.nivel).toContain('verbose');
      expect(parsed.mensaje).toBe('detallado');
    });
  });

  // ── Contexto por defecto ─────────────────────────────────────

  describe('contexto por defecto', () => {
    it('debe usar "App" si no se proporciona contexto en el constructor ni en la llamada', () => {
      const noContextService = new JsonLoggerService();
      noContextService.log('test');

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.contexto).toBe('App');
    });
  });

  // ── Colores ANSI ─────────────────────────────────────────────

  describe('colores ANSI', () => {
    it('debe incluir códigos ANSI en nivel cuando NO_COLOR no está definido', () => {
      delete process.env.NO_COLOR;
      delete process.env.FORCE_COLOR;

      service.log('test');

      const raw = stdoutOutput[0];
      // ANSI escape codes should be present in the nivel field
      expect(raw).toContain('\x1B[');
    });

    it('no debe incluir códigos ANSI cuando NO_COLOR está definido y FORCE_COLOR no', () => {
      process.env.NO_COLOR = '1';
      delete process.env.FORCE_COLOR;

      service.log('test');

      const raw = stdoutOutput[0];
      expect(raw).not.toContain('\x1B[');
    });

    it('debe incluir códigos ANSI cuando ambos NO_COLOR y FORCE_COLOR están definidos', () => {
      process.env.NO_COLOR = '1';
      process.env.FORCE_COLOR = '1';

      service.log('test');

      const raw = stdoutOutput[0];
      expect(raw).toContain('\x1B[');
    });
  });

  // ── Salida a stderr vs stdout ────────────────────────────────

  describe('destino de salida', () => {
    it('debe escribir error a stderr', () => {
      service.error('fail');

      expect(stderrOutput.length).toBe(1);
      expect(stdoutOutput.length).toBe(0);
    });

    it('debe escribir log a stdout', () => {
      service.log('info');

      expect(stdoutOutput.length).toBe(1);
      expect(stderrOutput.length).toBe(0);
    });

    it('debe escribir warn a stdout', () => {
      service.warn('alerta');

      expect(stdoutOutput.length).toBe(1);
      expect(stderrOutput.length).toBe(0);
    });

    it('debe escribir debug a stdout', () => {
      service.debug('dbg');

      expect(stdoutOutput.length).toBe(1);
      expect(stderrOutput.length).toBe(0);
    });

    it('debe escribir verbose a stdout', () => {
      service.verbose('vrb');

      expect(stdoutOutput.length).toBe(1);
      expect(stderrOutput.length).toBe(0);
    });
  });

  // ── Nueva línea al final ─────────────────────────────────────

  describe('formato de línea', () => {
    it('debe terminar con nueva línea en stdout', () => {
      service.log('test');
      expect(stdoutOutput[0].endsWith('\n')).toBe(true);
    });

    it('debe terminar con nueva línea en stderr', () => {
      service.error('fail');
      expect(stderrOutput[0].endsWith('\n')).toBe(true);
    });
  });

  // ── R4: Eventos de seguridad SIEM ──────────────────────────

  describe('security (SIEM events)', () => {
    it('R4: debe emitir evento de seguridad con nivel warn a stdout', () => {
      service.security({ eventType: 'AUTH_LOGIN_FAILURE', email: 'test@test.com' });

      expect(stdoutOutput.length).toBe(1);
      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      expect(parsed.nivel).toContain('warn');
      expect(parsed.contexto).toBe('SecurityAudit');
    });

    it('R4: debe incluir campo security:true en el evento', () => {
      service.security({ eventType: 'AUTH_LOGIN_SUCCESS', userId: 1, email: 'user@test.com' });

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      const msg = JSON.parse(parsed.mensaje);
      expect(msg.security).toBe(true);
      expect(msg.eventType).toBe('AUTH_LOGIN_SUCCESS');
      expect(msg.userId).toBe(1);
      expect(msg.email).toBe('user@test.com');
    });

    it('R4: debe emitir evento CSRF_REJECTED con ip y details', () => {
      service.security({ eventType: 'CSRF_REJECTED', ip: '10.0.0.1', details: { reason: 'invalid_token', path: '/api/v1/payments/create' } });

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      const msg = JSON.parse(parsed.mensaje);
      expect(msg.eventType).toBe('CSRF_REJECTED');
      expect(msg.ip).toBe('10.0.0.1');
      expect(msg.details.reason).toBe('invalid_token');
    });

    it('R4: debe emitir evento RATE_LIMIT_EXCEEDED', () => {
      service.security({ eventType: 'RATE_LIMIT_EXCEEDED', userId: 5, ip: '192.168.1.1', details: { limit: 5, ttl: 60000, path: '/auth/login' } });

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      const msg = JSON.parse(parsed.mensaje);
      expect(msg.eventType).toBe('RATE_LIMIT_EXCEEDED');
      expect(msg.userId).toBe(5);
    });

    it('R4: debe emitir evento AUTH_MFA_REQUIRED', () => {
      service.security({ eventType: 'AUTH_MFA_REQUIRED', userId: 2, email: 'admin@test.com' });

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      const msg = JSON.parse(parsed.mensaje);
      expect(msg.eventType).toBe('AUTH_MFA_REQUIRED');
    });

    it('R4: debe emitir evento AUTH_TOKEN_REVOKED', () => {
      service.security({ eventType: 'AUTH_TOKEN_REVOKED', details: { tokenType: 'access' } });

      const parsed = JSON.parse(stripAnsi(stdoutOutput[0]));
      const msg = JSON.parse(parsed.mensaje);
      expect(msg.eventType).toBe('AUTH_TOKEN_REVOKED');
      expect(msg.details.tokenType).toBe('access');
    });
  });
});
