import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BadgeComponent } from './badge.component';

describe('BadgeComponent', () => {
  let component: BadgeComponent;
  let fixture: ComponentFixture<BadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BadgeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(BadgeComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.componentRef.setInput('texto', 'Test');
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe mostrar el texto del badge', () => {
    fixture.componentRef.setInput('texto', 'En stock');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('En stock');
  });

  it('debe aplicar clase success para color success', () => {
    fixture.componentRef.setInput('texto', 'OK');
    fixture.componentRef.setInput('color', 'success');
    fixture.detectChanges();
    const span = (fixture.nativeElement as HTMLElement).querySelector('span');
    expect(span?.className).toContain('bg-green-100');
  });

  it('debe aplicar clase error para color error', () => {
    fixture.componentRef.setInput('texto', 'Error');
    fixture.componentRef.setInput('color', 'error');
    fixture.detectChanges();
    const span = (fixture.nativeElement as HTMLElement).querySelector('span');
    expect(span?.className).toContain('bg-red-100');
  });

  it('debe aplicar clase warning para color warning', () => {
    fixture.componentRef.setInput('texto', 'Alerta');
    fixture.componentRef.setInput('color', 'warning');
    fixture.detectChanges();
    const span = (fixture.nativeElement as HTMLElement).querySelector('span');
    expect(span?.className).toContain('bg-yellow-100');
  });

  it('debe aplicar clase info para color info', () => {
    fixture.componentRef.setInput('texto', 'Info');
    fixture.componentRef.setInput('color', 'info');
    fixture.detectChanges();
    const span = (fixture.nativeElement as HTMLElement).querySelector('span');
    expect(span?.className).toContain('bg-blue-100');
  });

  it('debe aplicar clase default por defecto', () => {
    fixture.componentRef.setInput('texto', 'Default');
    fixture.detectChanges();
    const span = (fixture.nativeElement as HTMLElement).querySelector('span');
    expect(span?.className).toContain('bg-gray-100');
  });
});
