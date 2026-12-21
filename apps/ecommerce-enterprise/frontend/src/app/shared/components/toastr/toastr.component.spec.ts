import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ToastrComponent } from './toastr.component';
import { ToastrService, MensajeToast } from '../../../core/services/toastr.service';

describe('ToastrComponent', () => {
  let component: ToastrComponent;
  let fixture: ComponentFixture<ToastrComponent>;

  let mockMensajes: ReturnType<typeof signal<MensajeToast[]>>;

  beforeEach(async () => {
    mockMensajes = signal<MensajeToast[]>([]);

    const mockToastrService = {
      mensajes: mockMensajes.asReadonly(),
      hayMensajes: signal(false),
      remover: jest.fn(),
    };
    (mockToastrService as any).hayMensajes = signal(false);

    await TestBed.configureTestingModule({
      imports: [ToastrComponent],
      providers: [
        { provide: ToastrService, useValue: mockToastrService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ToastrComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('no debe mostrar contenedor cuando no hay mensajes', () => {
    fixture.detectChanges();
    const container = (fixture.nativeElement as HTMLElement).querySelector('[aria-live]');
    expect(container).toBeFalsy();
  });

  it('debe mostrar contenedor cuando hay mensajes', () => {
    const service = TestBed.inject(ToastrService);
    (service as any).hayMensajes = signal(true);
    mockMensajes.set([{ id: 1, mensaje: 'Hola', tipo: 'success', duracion: 3000 }]);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Hola');
  });

  it('debe llamar remover al hacer click en un mensaje', () => {
    const service = TestBed.inject(ToastrService);
    (service as any).hayMensajes = signal(true);
    mockMensajes.set([{ id: 5, mensaje: 'Test', tipo: 'error', duracion: 5000 }]);
    fixture.detectChanges();
    const div = (fixture.nativeElement as HTMLElement).querySelector('[class*="flex items-center"]');
    div?.click();
    expect(service.remover).toHaveBeenCalledWith(5);
  });

  it('debe aplicar clase success para tipo success', () => {
    const service = TestBed.inject(ToastrService);
    (service as any).hayMensajes = signal(true);
    mockMensajes.set([{ id: 1, mensaje: 'OK', tipo: 'success', duracion: 3000 }]);
    fixture.detectChanges();
    const div = (fixture.nativeElement as HTMLElement).querySelector('[class*="bg-green-100"]');
    expect(div).toBeTruthy();
  });

  it('debe aplicar clase error para tipo error', () => {
    const service = TestBed.inject(ToastrService);
    (service as any).hayMensajes = signal(true);
    mockMensajes.set([{ id: 1, mensaje: 'Fail', tipo: 'error', duracion: 5000 }]);
    fixture.detectChanges();
    const div = (fixture.nativeElement as HTMLElement).querySelector('[class*="bg-red-100"]');
    expect(div).toBeTruthy();
  });
});
