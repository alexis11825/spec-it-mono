import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { BackButtonComponent } from './back-button.component';
import { TranslationService } from '../../../core/i18n';

describe('BackButtonComponent', () => {
  let component: BackButtonComponent;
  let fixture: ComponentFixture<BackButtonComponent>;
  let locationBackSpy: jest.Mock;

  beforeEach(async () => {
    locationBackSpy = jest.fn();

    await TestBed.configureTestingModule({
      imports: [BackButtonComponent],
      providers: [
        { provide: Location, useValue: { back: locationBackSpy } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BackButtonComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe mostrar etiqueta por defecto', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('shared.backButton.label');
  });

  it('debe mostrar etiqueta personalizada', () => {
    fixture.componentRef.setInput('etiqueta', 'Regresar');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Regresar');
  });

  it('debe llamar location.back al hacer click', () => {
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    btn?.click();
    expect(locationBackSpy).toHaveBeenCalled();
  });
});
