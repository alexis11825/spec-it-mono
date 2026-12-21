import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NotFoundComponent } from './not-found.component';
import { TranslationService } from '../../../core/i18n';

describe('NotFoundComponent', () => {
  let component: NotFoundComponent;
  let fixture: ComponentFixture<NotFoundComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NotFoundComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe mostrar icono por defecto', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('🔍');
  });

  it('debe mostrar icono personalizado', () => {
    fixture.componentRef.setInput('icono', '⚠️');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('⚠️');
  });

  it('debe mostrar título personalizado', () => {
    fixture.componentRef.setInput('titulo', 'Página no encontrada');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Página no encontrada');
  });

  it('debe mostrar mensaje personalizado', () => {
    fixture.componentRef.setInput('mensaje', 'La página que buscas no existe');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('La página que buscas no existe');
  });

  it('debe mostrar botón de acción cuando textoAccion está definido', () => {
    fixture.componentRef.setInput('textoAccion', 'Volver');
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(btn).toBeTruthy();
    expect(btn?.textContent).toContain('Volver');
  });

  it('no debe mostrar botón cuando textoAccion está vacío', () => {
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(btn).toBeFalsy();
  });

  it('debe emitir accion al hacer click en el botón', () => {
    fixture.componentRef.setInput('textoAccion', 'Reintentar');
    fixture.detectChanges();
    jest.spyOn(component.accion, 'emit');
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    btn?.click();
    expect(component.accion.emit).toHaveBeenCalled();
  });
});
