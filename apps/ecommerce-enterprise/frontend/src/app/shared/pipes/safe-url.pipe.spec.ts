import { SafeUrlPipe } from './safe-url.pipe';
import { DomSanitizer } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';

describe('SafeUrlPipe', () => {
  let pipe: SafeUrlPipe;
  let sanitizer: jest.Mocked<DomSanitizer>;

  beforeEach(() => {
    sanitizer = {
      bypassSecurityTrustUrl: jest.fn((url) => `safe:${url}`),
      sanitize: jest.fn((_, val) => val),
    } as any;
    TestBed.configureTestingModule({
      providers: [{ provide: DomSanitizer, useValue: sanitizer }],
    });
    pipe = TestBed.runInInjectionContext(() => new SafeUrlPipe());
  });

  it('debe retornar null para url null', () => {
    expect(pipe.transform(null)).toBeNull();
  });

  it('debe retornar null para url undefined', () => {
    expect(pipe.transform(undefined)).toBeNull();
  });

  it('debe retornar null para url vacía', () => {
    expect(pipe.transform('')).toBeNull();
  });

  it('debe sanitizar url de localhost', () => {
    pipe.transform('http://localhost:4200/api');
    expect(sanitizer.bypassSecurityTrustUrl).toHaveBeenCalledWith('http://localhost:4200/api');
  });

  it('debe sanitizar url de dominio permitido (odoo.al4.lat)', () => {
    pipe.transform('https://odoo.al4.lat/api');
    expect(sanitizer.bypassSecurityTrustUrl).toHaveBeenCalled();
  });

  it('debe procesar data:image/ URIs (pasa por dataUriToSafeUrl)', () => {
    const dataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const result = pipe.transform(dataUri);
    // data:image/ URIs are allowed; in jsdom createObjectURL may not exist so result varies
    expect(result).not.toBeNull();
    expect(sanitizer.bypassSecurityTrustUrl).toHaveBeenCalled();
  });

  it('debe retornar null para url de dominio no permitido', () => {
    expect(pipe.transform('https://evil.com/steal')).toBeNull();
    expect(sanitizer.bypassSecurityTrustUrl).not.toHaveBeenCalled();
  });

  it('debe retornar null para url malformada', () => {
    expect(pipe.transform('not-a-valid-url')).toBeNull();
  });

  it('debe retornar null para javascript: URI', () => {
    expect(pipe.transform('javascript:alert(1)')).toBeNull();
  });
});
