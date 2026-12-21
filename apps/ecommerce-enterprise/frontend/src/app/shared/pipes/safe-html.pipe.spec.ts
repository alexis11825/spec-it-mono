import { SafeHtmlPipe } from './safe-html.pipe';
import { DomSanitizer } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';

describe('SafeHtmlPipe', () => {
  let pipe: SafeHtmlPipe;
  let sanitizer: jest.Mocked<DomSanitizer>;

  beforeEach(() => {
    sanitizer = {
      sanitize: jest.fn((_, val) => val),
    } as any;
    TestBed.configureTestingModule({
      providers: [{ provide: DomSanitizer, useValue: sanitizer }],
    });
    pipe = TestBed.runInInjectionContext(() => new SafeHtmlPipe());
  });

  it('debe retornar null para valor null', () => {
    expect(pipe.transform(null)).toBeNull();
  });

  it('debe retornar null para valor undefined', () => {
    expect(pipe.transform(undefined)).toBeNull();
  });

  it('debe sanitizar HTML simple', () => {
    sanitizer.sanitize = jest.fn(() => 'sanitized');
    const result = pipe.transform('<strong>test</strong>');
    expect(sanitizer.sanitize).toHaveBeenCalledWith(1, '<strong>test</strong>');
  });

  it('debe sanitizar HTML con script', () => {
    sanitizer.sanitize = jest.fn(() => 'sanitized');
    pipe.transform('<script>alert(1)</script>');
    expect(sanitizer.sanitize).toHaveBeenCalledWith(1, '<script>alert(1)</script>');
  });
});
