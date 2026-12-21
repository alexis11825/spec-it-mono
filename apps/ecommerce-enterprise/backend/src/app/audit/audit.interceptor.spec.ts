import { of, throwError, Observable } from 'rxjs';
import { ExecutionContext, CallHandler } from '@nestjs/common';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

const mockAuditService = {
  registrar: jest.fn(),
};

function makeContext(request: any): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function makeCallHandler(observable: Observable<any>): CallHandler {
  return { handle: () => observable };
}

describe('AuditInterceptor', () => {
  let interceptor: AuditInterceptor;

  beforeEach(() => {
    jest.clearAllMocks();
    interceptor = new AuditInterceptor(mockAuditService as any);
  });

  it('debe estar definido', () => {
    expect(interceptor).toBeDefined();
  });

  describe('rutas auditadas', () => {
    it('debe registrar evento exitoso en /auth/login', (done) => {
      const ctx = makeContext({
        route: { path: '/auth/login' },
        method: 'POST',
        user: { id: 1, email: 'a@b.com' },
        ip: '127.0.0.1',
      });
      const handler = makeCallHandler(of({ token: 'x' }));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              accion: 'login',
              recurso: 'POST /auth/login',
              usuarioId: 1,
              email: 'a@b.com',
              ip: '127.0.0.1',
              resultado: 'exito',
            }),
          );
          done();
        },
      });
    });

    it('debe registrar evento exitoso en /auth/register', (done) => {
      const ctx = makeContext({
        route: { path: '/auth/register' },
        method: 'POST',
        user: null,
        ip: '10.0.0.1',
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              accion: 'registro',
              resultado: 'exito',
            }),
          );
          done();
        },
      });
    });

    it('debe registrar evento fallo cuando el handler lanza error', (done) => {
      const ctx = makeContext({
        route: { path: '/auth/login' },
        method: 'POST',
        user: { id: 2, email: 'x@y.com' },
        ip: '192.168.1.1',
      });
      const handler = makeCallHandler(throwError(() => new Error('Credenciales inválidas')));

      interceptor.intercept(ctx, handler).subscribe({
        error: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              accion: 'login',
              resultado: 'fallo',
              detalles: { error: 'Credenciales inválidas' },
            }),
          );
          done();
        },
      });
    });

    it('debe usar request.url cuando route.path no existe', (done) => {
      const ctx = makeContext({
        url: '/payments/create',
        method: 'POST',
        user: { id: 3, email: 'z@w.com' },
        ip: '10.0.0.2',
        connection: { remoteAddress: '10.0.0.2' },
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              accion: 'crear_pago',
              recurso: 'POST /payments/create',
            }),
          );
          done();
        },
      });
    });

    it('debe manejar x-forwarded-for como ip', (done) => {
      const ctx = makeContext({
        route: { path: '/orders' },
        method: 'POST',
        user: { id: 4, email: 'c@d.com' },
        headers: { 'x-forwarded-for': '203.0.113.50' },
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              ip: '203.0.113.50',
            }),
          );
          done();
        },
      });
    });

    it('debe manejar x-forwarded-for como array extrayendo primer elemento', (done) => {
      const ctx = makeContext({
        route: { path: '/auth/refresh' },
        method: 'POST',
        user: { id: 5, email: 'e@f.com' },
        headers: { 'x-forwarded-for': ['1.2.3.4', '5.6.7.8'] },
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              ip: '1.2.3.4',
            }),
          );
          done();
        },
      });
    });

    it('debe registrar crear_orden para /orders', (done) => {
      const ctx = makeContext({
        route: { path: '/orders' },
        method: 'POST',
        user: { id: 6, email: 'g@h.com' },
        ip: '10.0.0.3',
      });
      const handler = makeCallHandler(of({ id: 100 }));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              accion: 'crear_orden',
              recurso: 'POST /orders',
            }),
          );
          done();
        },
      });
    });

    it('debe registrar webhook_pago para /payments/webhook', (done) => {
      const ctx = makeContext({
        route: { path: '/payments/webhook' },
        method: 'POST',
        user: null,
        ip: '10.0.0.4',
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              accion: 'webhook_pago',
            }),
          );
          done();
        },
      });
    });
  });

  describe('rutas no auditadas', () => {
    it('no debe registrar evento para ruta no auditada', (done) => {
      const ctx = makeContext({
        route: { path: '/products' },
        method: 'GET',
        user: { id: 1, email: 'a@b.com' },
        ip: '127.0.0.1',
      });
      const handler = makeCallHandler(of([]));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).not.toHaveBeenCalled();
          done();
        },
      });
    });

    it('no debe registrar evento para ruta parcial que no coincide', (done) => {
      const ctx = makeContext({
        route: { path: '/coupons/validate' },
        method: 'GET',
        user: { id: 1, email: 'a@b.com' },
        ip: '127.0.0.1',
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).not.toHaveBeenCalled();
          done();
        },
      });
    });

    it('no debe auditar un GET público que comparte ruta con una escritura del panel', (done) => {
      const ctx = makeContext({
        route: { path: '/products/:id' },
        method: 'GET',
        user: { id: 1, email: 'a@b.com' },
        ip: '127.0.0.1',
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).not.toHaveBeenCalled();
          done();
        },
      });
    });
  });

  describe('acciones críticas del panel', () => {
    function expectAccion(ruta: string, method: string, accion: string, done: jest.DoneCallback): void {
      const ctx = makeContext({
        route: { path: ruta },
        method,
        user: { id: 9, email: 'admin@tienda.cu' },
        ip: '10.0.0.9',
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({ accion, recurso: `${method} ${ruta}` }),
          );
          done();
        },
      });
    }

    it('debe auditar el logout', (done) => expectAccion('/auth/logout', 'POST', 'logout', done));

    it('debe auditar la invitación de un usuario', (done) =>
      expectAccion('/admin/users/invitar', 'POST', 'invitar_usuario', done));

    it('debe auditar el reenvío de una invitación', (done) =>
      expectAccion('/admin/users/:id/reinvitar', 'POST', 'reenviar_invitacion', done));

    it('debe auditar el cambio de rol (ruta específica antes que la genérica)', (done) =>
      expectAccion('/admin/users/:id/rol', 'PATCH', 'cambiar_rol_usuario', done));

    it('debe auditar la activación/desactivación de un usuario', (done) =>
      expectAccion('/admin/users/:id/activo', 'PATCH', 'cambiar_activo_usuario', done));

    it('debe auditar la actualización de la configuración', (done) =>
      expectAccion('/configuracion', 'PATCH', 'actualizar_configuracion', done));

    it('debe auditar el cambio de estado de un pedido (ruta específica antes que /orders)', (done) =>
      expectAccion('/orders/:id/status', 'PATCH', 'cambiar_estado_orden', done));

    it('debe auditar el envío de un pedido', (done) =>
      expectAccion('/orders/:id/ship', 'POST', 'enviar_orden', done));

    it('debe auditar la edición de un producto', (done) =>
      expectAccion('/products/:id', 'PATCH', 'editar_producto', done));

    it('debe auditar la aceptación de una invitación', (done) =>
      expectAccion('/auth/invitacion', 'POST', 'aceptar_invitacion', done));

    it('debe auditar el reembolso de un pago', (done) =>
      expectAccion('/payments/:id/refund', 'POST', 'reembolsar_pago', done));
  });

  describe('usuario e ip', () => {
    it('debe manejar request sin usuario ni ip', (done) => {
      const ctx = makeContext({
        route: { path: '/auth/login' },
        method: 'POST',
        headers: {},
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              usuarioId: undefined,
              email: undefined,
              ip: undefined,
            }),
          );
          done();
        },
      });
    });

    it('debe usar connection.remoteAddress como fallback de ip', (done) => {
      const ctx = makeContext({
        route: { path: '/auth/login' },
        method: 'POST',
        user: null,
        connection: { remoteAddress: '172.16.0.1' },
        headers: {},
      });
      const handler = makeCallHandler(of({}));

      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          expect(mockAuditService.registrar).toHaveBeenCalledWith(
            expect.objectContaining({
              ip: '172.16.0.1',
            }),
          );
          done();
        },
      });
    });
  });
});
