import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PasswordToggleComponent } from './password-toggle.component';

describe('PasswordToggleComponent', () => {
  let component: PasswordToggleComponent;
  let fixture: ComponentFixture<PasswordToggleComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PasswordToggleComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PasswordToggleComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe mostrar icono de ojo cuando no visible', () => {
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute('aria-label')).toBe('Mostrar contraseña');
  });

  it('debe mostrar icono de ojo-tachado cuando visible', () => {
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(btn?.getAttribute('aria-label')).toBe('Ocultar contraseña');
  });

  it('debe emitir visibleChange con valor alternado al hacer click', () => {
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    jest.spyOn(component.visibleChange, 'emit');
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    btn?.click();
    expect(component.visibleChange.emit).toHaveBeenCalledWith(true);
  });

  it('debe emitir false al alternar desde visible=true', () => {
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    jest.spyOn(component.visibleChange, 'emit');
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    btn?.click();
    expect(component.visibleChange.emit).toHaveBeenCalledWith(false);
  });

  it('debe tener aria-pressed según estado visible', () => {
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(btn?.getAttribute('aria-pressed')).toBe('true');
  });

  it('debe tener type="button" para evitar submit', () => {
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(btn?.getAttribute('type')).toBe('button');
  });
});
