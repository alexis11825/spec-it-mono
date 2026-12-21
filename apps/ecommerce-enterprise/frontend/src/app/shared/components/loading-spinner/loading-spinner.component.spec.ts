import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoadingSpinnerComponent } from './loading-spinner.component';

describe('LoadingSpinnerComponent', () => {
  let component: LoadingSpinnerComponent;
  let fixture: ComponentFixture<LoadingSpinnerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoadingSpinnerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LoadingSpinnerComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe renderizar spinner con tamaño md por defecto', () => {
    fixture.detectChanges();
    const spinner = (fixture.nativeElement as HTMLElement).querySelector('.spinner-md');
    expect(spinner).toBeTruthy();
  });

  it('debe renderizar spinner con tamaño sm', () => {
    fixture.componentRef.setInput('tamano', 'sm');
    fixture.detectChanges();
    const spinner = (fixture.nativeElement as HTMLElement).querySelector('.spinner-sm');
    expect(spinner).toBeTruthy();
  });

  it('debe renderizar spinner con tamaño lg', () => {
    fixture.componentRef.setInput('tamano', 'lg');
    fixture.detectChanges();
    const spinner = (fixture.nativeElement as HTMLElement).querySelector('.spinner-lg');
    expect(spinner).toBeTruthy();
  });

  it('debe mostrar mensaje cuando se proporciona', () => {
    fixture.componentRef.setInput('mensaje', 'Cargando...');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Cargando...');
  });

  it('no debe mostrar mensaje cuando está vacío', () => {
    fixture.detectChanges();
    const p = (fixture.nativeElement as HTMLElement).querySelector('p');
    expect(p).toBeFalsy();
  });
});
