import { TestBed } from '@angular/core/testing';
import { AdminAuditComponent } from './admin-audit.component';
import { AdminService, AdminAuditEntry } from './admin.service';
import { PLATFORM_ID } from '@angular/core';

describe('AdminAuditComponent', () => {
  let component: AdminAuditComponent;
  let adminMock: { obtenerAuditoria: jest.Mock; obtenerUsuariosMapa: jest.Mock };

  const mockEntries: AdminAuditEntry[] = [
    { id: 1, accion: 'login', recurso: 'POST /auth/login', usuarioId: 1, email: 'test@test.com', detalles: null, resultado: 'exito', timestamp: '2026-01-01T00:00:00Z' },
    { id: 2, accion: 'crear_orden', recurso: 'POST /orders', usuarioId: null, detalles: { error: 'Bad request' }, resultado: 'fallo', timestamp: '2026-01-02T00:00:00Z' },
  ];

  beforeEach(() => {
    adminMock = {
      obtenerAuditoria: jest.fn().mockResolvedValue(mockEntries),
      obtenerUsuariosMapa: jest.fn().mockResolvedValue(new Map()),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminAuditComponent,
        { provide: AdminService, useValue: adminMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminAuditComponent);
  });

  afterEach(() => jest.restoreAllMocks());

  it('debe crearse', () => expect(component).toBeTruthy());

  it('debe cargar auditoría al inicializar', async () => {
    await component.cargar();
    expect(adminMock.obtenerAuditoria).toHaveBeenCalled();
    expect(component.entradas()).toEqual(mockEntries);
    expect(component.cargando()).toBe(false);
  });

  it('debe setear error si falla la carga', async () => {
    adminMock.obtenerAuditoria.mockRejectedValueOnce(new Error('fallo'));
    await component.cargar();
    expect(component.error()).toBe('fallo');
    expect(component.cargando()).toBe(false);
  });

  describe('formatDetalles', () => {
    it('debe retornar "—" si detalles es null', () => {
      expect(component.formatDetalles(null)).toBe('—');
    });

    it('debe retornar "—" si detalles es undefined', () => {
      expect(component.formatDetalles(undefined)).toBe('—');
    });

    it('debe retornar "—" si detalles es un objeto vacío', () => {
      expect(component.formatDetalles({})).toBe('—');
    });

    it('debe formatear un objeto simple como "clave: valor"', () => {
      expect(component.formatDetalles({ error: 'Bad request' })).toBe('error: Bad request');
    });

    it('debe formatear múltiples claves separadas por coma', () => {
      const result = component.formatDetalles({ error: 'timeout', status: 503 });
      expect(result).toContain('error: timeout');
      expect(result).toContain('status: 503');
    });

    it('debe serializar valores anidados como JSON', () => {
      expect(component.formatDetalles({ nested: { a: 1 } })).toBe('nested: {"a":1}');
    });
  });
});
