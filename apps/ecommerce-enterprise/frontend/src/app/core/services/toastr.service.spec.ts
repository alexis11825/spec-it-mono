import { TestBed } from '@angular/core/testing';
import { ToastrService, MensajeToast } from './toastr.service';

describe('ToastrService', () => {
  let service: ToastrService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastrService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  it('mensajes debe estar vacío inicialmente', () => {
    expect(service.mensajes()).toEqual([]);
  });

  it('hayMensajes debe ser false inicialmente', () => {
    expect(service.hayMensajes()).toBe(false);
  });

  describe('métodos de conveniencia', () => {
    it('exito debe agregar un mensaje de tipo success', () => {
      service.exito('Operación exitosa');
      const msgs = service.mensajes();
      expect(msgs.length).toBe(1);
      expect(msgs[0].mensaje).toBe('Operación exitosa');
      expect(msgs[0].tipo).toBe('success');
      expect(msgs[0].duracion).toBe(3000);
    });

    it('error debe agregar un mensaje de tipo error', () => {
      service.error('Algo falló');
      const msgs = service.mensajes();
      expect(msgs.length).toBe(1);
      expect(msgs[0].tipo).toBe('error');
      expect(msgs[0].duracion).toBe(5000);
    });

    it('advertencia debe agregar un mensaje de tipo warning', () => {
      service.advertencia('Cuidado');
      const msgs = service.mensajes();
      expect(msgs.length).toBe(1);
      expect(msgs[0].tipo).toBe('warning');
      expect(msgs[0].duracion).toBe(4000);
    });

    it('info debe agregar un mensaje de tipo info', () => {
      service.info('Información');
      const msgs = service.mensajes();
      expect(msgs.length).toBe(1);
      expect(msgs[0].tipo).toBe('info');
      expect(msgs[0].duracion).toBe(3000);
    });

    it('debe permitir duración personalizada', () => {
      service.exito('Rápido', 1000);
      expect(service.mensajes()[0].duracion).toBe(1000);
    });
  });

  describe('id incremental', () => {
    it('debe asignar IDs incrementales', () => {
      service.exito('uno');
      service.error('dos');
      service.info('tres');
      const msgs = service.mensajes();
      expect(msgs[0].id).toBeLessThan(msgs[1].id);
      expect(msgs[1].id).toBeLessThan(msgs[2].id);
    });
  });

  describe('remover', () => {
    it('debe remover un mensaje por su id', () => {
      service.exito('A');
      service.error('B');
      const idARemover = service.mensajes()[0].id;
      service.remover(idARemover);
      expect(service.mensajes().length).toBe(1);
      expect(service.mensajes()[0].mensaje).toBe('B');
    });

    it('no debe fallar al remover un id inexistente', () => {
      service.exito('A');
      service.remover(9999);
      expect(service.mensajes().length).toBe(1);
    });
  });

  describe('limpiar', () => {
    it('debe eliminar todos los mensajes', () => {
      service.exito('A');
      service.error('B');
      service.info('C');
      service.limpiar();
      expect(service.mensajes()).toEqual([]);
      expect(service.hayMensajes()).toBe(false);
    });
  });

  describe('auto-remoción por duración', () => {
    it('debe programar auto-remoción con duración > 0', () => {
      jest.useFakeTimers();
      service.exito('Temporal', 1000);
      expect(service.mensajes().length).toBe(1);

      jest.advanceTimersByTime(1000);
      expect(service.mensajes().length).toBe(0);

      jest.useRealTimers();
    });

    it('no debe auto-remover si duración es 0', () => {
      jest.useFakeTimers();
      service.exito('Persistente', 0);
      jest.advanceTimersByTime(10000);
      expect(service.mensajes().length).toBe(1);

      jest.useRealTimers();
    });
  });
});
