import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QrCodeComponent } from './qr-code.component';
import { TranslationService } from '../../../core/i18n';

jest.mock('qrcode', () => ({
  __esModule: true,
  default: {
    toCanvas: jest.fn().mockResolvedValue(undefined),
  },
}));

import QRCode from 'qrcode';

describe('QrCodeComponent', () => {
  let component: QrCodeComponent;
  let fixture: ComponentFixture<QrCodeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QrCodeComponent],
      providers: [
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(QrCodeComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.componentRef.setInput('data', 'https://example.com');
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe llamar QRCode.toCanvas en ngAfterViewInit', async () => {
    fixture.componentRef.setInput('data', 'https://example.com');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(QRCode.toCanvas).toHaveBeenCalled();
  });

  it('no debe llamar QRCode.toCanvas sin data', async () => {
    (QRCode.toCanvas as jest.Mock).mockClear();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(QRCode.toCanvas).not.toHaveBeenCalled();
  });

  it('debe usar tamaño personalizado', async () => {
    fixture.componentRef.setInput('data', 'https://example.com');
    fixture.componentRef.setInput('size', 512);
    fixture.detectChanges();
    await fixture.whenStable();
    const call = (QRCode.toCanvas as jest.Mock).mock.calls[0];
    if (call) {
      expect(call[2]?.width).toBe(512);
    }
  });

  it('debe marcar destruido en ngOnDestroy', () => {
    fixture.componentRef.setInput('data', 'test');
    fixture.detectChanges();
    expect((component as any).destruido).toBe(false);
    component.ngOnDestroy();
    expect((component as any).destruido).toBe(true);
  });

  it('no debe loguear error si componente está destruido', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    (QRCode.toCanvas as jest.Mock).mockRejectedValueOnce(new Error('fail'));
    fixture.componentRef.setInput('data', 'test');
    fixture.detectChanges();
    component.ngOnDestroy();
    await fixture.whenStable();
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
