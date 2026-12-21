import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { AuditService } from './audit.service';

/** Regla de auditoría: ruta (patrón de Express), método HTTP y acción a registrar. */
interface ReglaAuditoria {
  ruta: string;
  metodo?: string;
  accion: string;
}

/**
 * Acciones de auditoría registradas automáticamente por ruta.
 *
 * El orden importa: las rutas específicas van ANTES que las genéricas, porque
 * la búsqueda se queda con la primera coincidencia. Por eso
 * '/admin/users/invitar' precede a '/admin/users' y '/orders/:id/ship' a
 * '/orders'. `metodo` evita auditar lecturas públicas que comparten ruta con
 * escrituras del panel (p. ej. GET /products/:id frente a PATCH /products/:id).
 */
const ACCIONES_POR_RUTA: ReglaAuditoria[] = [
  // ── Autenticación ──────────────────────────────────────────
  { ruta: '/auth/invitacion', metodo: 'POST', accion: 'aceptar_invitacion' },
  { ruta: '/auth/login', metodo: 'POST', accion: 'login' },
  { ruta: '/auth/logout', metodo: 'POST', accion: 'logout' },
  { ruta: '/auth/register', metodo: 'POST', accion: 'registro' },
  { ruta: '/auth/refresh', metodo: 'POST', accion: 'refresh_token' },
  { ruta: '/auth/forgot-password', metodo: 'POST', accion: 'solicitar_reset_password' },
  { ruta: '/auth/reset-password', metodo: 'POST', accion: 'reset_password' },
  { ruta: '/auth/profile', metodo: 'GET', accion: 'consultar_perfil' },

  // ── Usuarios del panel ─────────────────────────────────────
  { ruta: '/admin/users/invitar', metodo: 'POST', accion: 'invitar_usuario' },
  { ruta: '/admin/users/recalcular-segmento', metodo: 'POST', accion: 'recalcular_segmentos' },
  { ruta: '/admin/users/:id/reinvitar', metodo: 'POST', accion: 'reenviar_invitacion' },
  { ruta: '/admin/users/:id/rol', metodo: 'PATCH', accion: 'cambiar_rol_usuario' },
  { ruta: '/admin/users/:id/activo', metodo: 'PATCH', accion: 'cambiar_activo_usuario' },
  { ruta: '/admin/users/:id/segmento', metodo: 'PATCH', accion: 'cambiar_segmento_cliente' },

  // ── Roles y permisos ───────────────────────────────────────
  { ruta: '/admin/roles/:id', metodo: 'PATCH', accion: 'actualizar_rol' },
  { ruta: '/admin/roles/:id', metodo: 'DELETE', accion: 'eliminar_rol' },
  { ruta: '/admin/roles', metodo: 'POST', accion: 'crear_rol' },

  // ── Ajustes de la tienda ───────────────────────────────────
  { ruta: '/configuracion/metodos-pago/activar', metodo: 'POST', accion: 'activar_metodo_pago' },
  { ruta: '/configuracion', metodo: 'PATCH', accion: 'actualizar_configuracion' },

  // ── Pedidos ────────────────────────────────────────────────
  { ruta: '/orders/:id/status', metodo: 'PATCH', accion: 'cambiar_estado_orden' },
  { ruta: '/orders/:id/ship', metodo: 'POST', accion: 'enviar_orden' },
  { ruta: '/orders/:id/deliver', metodo: 'POST', accion: 'entregar_orden' },
  { ruta: '/orders/:id/cancel', metodo: 'POST', accion: 'cancelar_orden' },
  { ruta: '/orders', metodo: 'POST', accion: 'crear_orden' },

  // ── Pagos ──────────────────────────────────────────────────
  { ruta: '/payments/:id/refund', metodo: 'POST', accion: 'reembolsar_pago' },
  { ruta: '/payments/create', metodo: 'POST', accion: 'crear_pago' },
  { ruta: '/payments/webhook', metodo: 'POST', accion: 'webhook_pago' },

  // ── Catálogo ───────────────────────────────────────────────
  { ruta: '/products/sync-odoo', metodo: 'POST', accion: 'sincronizar_productos' },
  { ruta: '/products/:id', metodo: 'PATCH', accion: 'editar_producto' },
  { ruta: '/products/:id', metodo: 'DELETE', accion: 'eliminar_producto' },
  { ruta: '/products', metodo: 'POST', accion: 'crear_producto' },
];

/**
 * Interceptor que registra automáticamente eventos de auditoría
 * para las operaciones sensibles definidas en ACCIONES_POR_RUTA.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const ruta: string = request.route?.path || (request.originalUrl ?? request.url ?? '').split('?')[0];
    const metodo = `${request.method}`.toUpperCase();
    const regla = ACCIONES_POR_RUTA.find(
      (r) => ruta.includes(r.ruta) && (!r.metodo || r.metodo === metodo),
    );

    if (!regla) {
      // Ruta no auditada, continuar sin registro
      return next.handle();
    }

    const accion = regla.accion;
    const usuario = request.user;
    const ip = request.ip || request.headers['x-forwarded-for'] || request.connection?.remoteAddress;

    return next.handle().pipe(
      tap({
        next: () => {
          this.auditService.registrar({
            accion,
            recurso: `${metodo} ${ruta}`,
            usuarioId: usuario?.id,
            email: usuario?.email,
            ip: typeof ip === 'string' ? ip : ip?.[0],
            resultado: 'exito',
            timestamp: new Date(),
            detalles: {},
          });
        },
        error: (error) => {
          this.auditService.registrar({
            accion,
            recurso: `${metodo} ${ruta}`,
            usuarioId: usuario?.id,
            email: usuario?.email,
            ip: typeof ip === 'string' ? ip : ip?.[0],
            resultado: 'fallo',
            timestamp: new Date(),
            detalles: { error: error.message },
          });
        },
      }),
    );
  }
}