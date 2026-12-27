import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '@environments/environment';
import { map } from 'rxjs/operators';

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
  orderCount: number;
}

export interface EmbudoConversion {
  visitas: number;
  carrito: number;
  checkout: number;
  compra: number;
  tasaVisitaCarrito: number;
  tasaCarritoCheckout: number;
  tasaCheckoutCompra: number;
}

export interface ResumenKpis {
  ventasHoy: number;
  ventasMes: number;
  ventasMesAnterior: number;
  ordenesHoy: number;
  ordenesMes: number;
  ordenesMesAnterior: number;
  ticketPromedioMes: number;
}

export interface ClientesKpis {
  total: number;
  nuevosMes: number;
  nuevosMesAnterior: number;
}

// ── Contabilidad (comprobantes → Odoo) ──────────────────────────────

export type ComprobanteEstado = 'pendiente' | 'sincronizado' | 'error' | 'fallido';

export interface ComprobanteContable {
  id: number;
  orderId: number;
  paymentId: number | null;
  tipo: string;
  estado: ComprobanteEstado;
  monto: number;
  moneda: string;
  odooModel: string | null;
  odooId: number | null;
  odooRef: string | null;
  intentos: number;
  ultimoError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComprobanteProblematico {
  id: number;
  orderId: number;
  tipo: string;
  estado: ComprobanteEstado;
  intentos: number;
  ultimoError: string | null;
  updatedAt: string | null;
}

export interface ContabilidadResumen {
  porEstado: Record<ComprobanteEstado, number>;
  porTipo: Array<{ tipo: string; estado: ComprobanteEstado; total: number }>;
  ordenesPagadas: number;
  facturasSincronizadas: number;
  ordenesPagadasSinFactura: number[];
  problematicos: ComprobanteProblematico[];
  ultimaSincronizacion: string | null;
}

export interface AdminStats {
  productos: number | null;
  ordenes: number | null;
  usuarios: number | null;
}

export interface AdminProduct {
  id: number;
  odooId?: number;
  codigo?: string;
  nombre: string;
  descripcion?: string;
  precio: number;
  currency: string;
  stock: number;
  stockDisponible?: number;
  imagen?: string;
  categoria?: string;
  etiqueta?: string;
  calificacion?: number;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrder {
  id: number;
  userId: number;
  total: number;
  subtotal: number;
  currency: string;
  status: string;
  metodoPago?: string;
  /** 'domicilio' | 'recogida' — determina cómo mostrar la dirección. */
  tipoEnvio?: string;
  puntoRecogidaId?: number | null;
  /** JSON con la dirección capturada en el checkout (calle, municipio, provincia…). */
  direccionEnvio?: Record<string, unknown> | null;
  notas?: string | null;
  trackingNumber?: string | null;
  carrier?: string | null;
  trackingUrl?: string | null;
  shippingCost?: number;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  couponCode?: string;
  discountPercent: number;
  discountAmount: number;
  freeShipping?: boolean;
  items?: AdminOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrderItem {
  id: number;
  orderId: number;
  productId: number;
  nombre?: string;
  price: number;
  quantity: number;
}

/** Filtros que resuelve el servidor en `GET /orders`. */
export interface AdminOrderFiltros {
  page?: number;
  limit?: number;
  /** Estado exacto; `all` se traduce a "sin filtro" antes de enviarlo. */
  status?: string;
  /** `YYYY-MM-DD`: incluye el día completo. */
  from?: string;
  to?: string;
  /** Busca por ID de orden, ID de cliente, nombre o email. */
  q?: string;
}

export interface AdminOrderPagina {
  data: AdminOrder[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminUser {
  id: number;
  nombre: string;
  apellido?: string;
  email: string;
  telefono?: string;
  rol: string;
  activo: boolean;
  emailVerificado: boolean;
  createdAt: string;
  updatedAt: string;
  segmento?: string | null;
  notas?: string | null;
}

export interface ClientePaginado {
  data: AdminUser[];
  total: number;
}

export interface AdminCoupon {
  id: number;
  code: string;
  discountPercent: number;
  description?: string;
  usageLimit?: number;
  usedCount?: number;
  validFrom?: string;
  validUntil?: string;
  minOrderAmount?: number;
  freeShipping?: boolean;
  perUserLimit?: number;
  activo?: boolean;
}

export interface AdminInventoryItem {
  id: number;
  productId: number;
  stockDisponible: number;
  stockReservado: number;
  stockMinimo: number;
  odooSyncedAt?: string;
}

export interface AdminAuditEntry {
  id: number;
  accion: string;
  recurso: string;
  usuarioId?: number | null;
  email?: string | null;
  ip?: string | null;
  detalles?: Record<string, any> | null;
  resultado?: string;
  timestamp: string;
}

export interface AuditoriaFiltros {
  accion?: string;
  resultado?: 'exito' | 'fallo' | '';
  usuarioId?: number;
  desde?: string;
  hasta?: string;
  limit?: number;
}

/** Rol del panel con sus permisos granulares (módulo × acción). */
export interface AdminRole {
  id: number;
  name: string;
  displayName: string;
  description?: string | null;
  isSystem: boolean;
  permissions?: Array<{ id: number; module: string; action: string }>;
}

export interface ExchangeRateItem {
  id: number;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminReview {
  id: number;
  productId?: number;
  nombreProducto?: string | null;
  usuarioId: number;
  nombreUsuario: string;
  calificacion: number;
  comentario: string;
  createdAt: string;
}

export interface AdminPickupLocation {
  id: number;
  nombre: string;
  direccion: string;
  municipio: string;
  provincia: string;
  activo: boolean;
  horario?: string;
  telefono?: string;
}

export interface AdminShippingZone {
  id: number;
  nombre: string;
  provincias: string[];
  tarifaFija: number;
  envioGratisDesde: number | null;
  tarifaPorKg: number | null;
  metodosEnvio: string[];
  activo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Localidad (pueblo) con tarifa propia de envío, autónoma de la zona. */
export interface AdminShippingLocalidad {
  id: number;
  provincia: string;
  municipio: string;
  nombre: string;
  tarifaFija: number;
  activo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminOrderPayment {
  paymentId: number;
  orderId: number;
  amount: number;
  currency: string;
  method: string | null;
  status: string;
  createdAt?: string;
}

export interface AdminOrderStatusHistory {
  id: number;
  orderId: number;
  fromStatus: string;
  toStatus: string;
  userId?: number | null;
  userName?: string | null;
  timestamp: string;
}

/** Papel adjunto a una orden (lista de empaque, manifiesto, comprobante…). */
export type TipoDocumentoOrden =
  | 'lista_empaque'
  | 'factura'
  | 'manifiesto'
  | 'comprobante_entrega'
  | 'otro';

export interface AdminOrderDocument {
  id: string;
  orderId: number;
  tipo: TipoDocumentoOrden;
  nombre: string;
  mime: string;
  tamanio: number;
  subidoPor?: number | null;
  creadoEn: string;
}

// ── Dashboard Stats ──────────────────────────────────────────

export interface RevenueDataPoint {
  date: string;
  revenue: number;
  orderCount: number;
}

export interface OrdersByStatus {
  draft: number;
  confirmed: number;
  pending_verification: number;
  paid: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  refunded: number;
}

export interface TopProduct {
  productId: number;
  nombre: string;
  totalVendido: number;
  ingresos: number;
}

export interface TopCategory {
  categoria: string;
  totalVendido: number;
  ingresos: number;
  ordenes: number;
}

export interface LowStockAlert {
  productId: number;
  nombre: string;
  stockDisponible: number;
  stockMinimo: number;
}

// ── Conciliación EnZona ─────────────────────────────────────────────

export type CategoriaConciliacion =
  | 'SIN_REGISTRO_EN_ENZONA'
  | 'SIN_REGISTRO_EN_VENTAS'
  | 'DIFERENCIA_IMPORTE'
  | 'ESTADO_CONFLICTIVO'
  | 'DEVOLUCION_NO_REFLEJADA'
  | 'DEVOLUCION_NO_ENCONTRADA';

export interface ConciliacionTotales {
  enzonaPagos: number;
  enzonaDevoluciones: number;
  enzonaMontoPagos: number;
  enzonaMontoDevoluciones: number;
  enzonaComisiones: number;
  localPagos: number;
  localMonto: number;
  localReembolsos: number;
  localMontoReembolsado: number;
  porCategoria: Record<CategoriaConciliacion, number>;
  totalDiferencias: number;
}

export interface ConciliacionDiferencia {
  id: number;
  runId: number;
  categoria: CategoriaConciliacion;
  severidad: 'alta' | 'media' | 'baja';
  orderId: number | null;
  paymentId: number | null;
  montoEnzona: number | string | null;
  montoLocal: number | string | null;
  diferencia: number | string | null;
  estadoEnzona: string | null;
  estadoLocal: string | null;
  tipoEnzona: string | null;
  noOperacion: string | null;
  noOperacionComercio: string | null;
  descripcion: string | null;
  fechaEnzona: string | null;
  usuario: string | null;
  comision: number | string | null;
  detalle: Record<string, unknown> | null;
}

export interface ConciliacionRun {
  id: number;
  archivoNombre: string;
  archivoHash: string;
  fechaDesde: string | null;
  fechaHasta: string | null;
  comercio: string | null;
  enzonaOperaciones: number;
  enzonaMontoTotal: number | string;
  enzonaTotalDevuelto: number | string;
  enzonaTotalComisiones: number | string;
  localPagos: number;
  localMonto: number | string;
  localReembolsos: number;
  localMontoReembolsado: number | string;
  totalDiferencias: number;
  totalesPorCategoria: Record<string, number>;
  ejecutadoPor: number | null;
  createdAt: string;
  diferencias?: ConciliacionDiferencia[];
}

export interface QRStaticoConfig {
  qrCodeData: string | null;
  qrImageUrl: string | null;
  vendorIdentityCode: string | null;
}

export interface PagoQRStatico {
  id: number;
  enzonaTransactionId: string;
  vendorIdentityCode: string | null;
  merchantOpId: string | null;
  amount: number | string | null;
  currency: string;
  status: 'unassigned' | 'assigned' | 'ignored';
  paymentId: number | null;
  orderId: number | null;
  receivedAt: string;
  assignedAt: string | null;
  assignedBy: string | null;
  notes: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  // ── Estadísticas ──────────────────────────────────────────

  async obtenerEstadisticas(): Promise<AdminStats> {
    const [productos, ordenes, usuarios] = await Promise.allSettled([
      firstValueFrom(this.http.get<number>(`${this.apiUrl}/products/count`)),
      firstValueFrom(this.http.get<number>(`${this.apiUrl}/orders/count`)),
      firstValueFrom(this.http.get<number>(`${this.apiUrl}/admin/users/count`)),
    ]);

    return {
      productos: productos.status === 'fulfilled' ? productos.value : null,
      ordenes: ordenes.status === 'fulfilled' ? ordenes.value : null,
      usuarios: usuarios.status === 'fulfilled' ? usuarios.value : null,
    };
  }

  // ── Productos (solo lectura — la fuente de verdad es Odoo) ──

  async obtenerProductos(): Promise<AdminProduct[]> {
    return firstValueFrom(
      this.http.get<AdminProduct[]>(`${this.apiUrl}/products/admin`, { withCredentials: true }),
    );
  }

  async cambiarActivoProducto(id: number, activo: boolean): Promise<AdminProduct> {
    return firstValueFrom(this.http.patch<AdminProduct>(`${this.apiUrl}/products/${id}`, { activo }, { withCredentials: true }));
  }

  // ── Órdenes ───────────────────────────────────────────────

  /**
   * Listado paginado. Los filtros se resuelven en el servidor (status, fechas,
   * búsqueda), así que `total` es el total filtrado, no el de la página.
   */
  async obtenerOrdenes(filtros: AdminOrderFiltros = {}): Promise<AdminOrderPagina> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor !== undefined && valor !== null && valor !== '') {
        params = params.set(clave, String(valor));
      }
    }
    const res = await firstValueFrom(
      this.http.get<AdminOrder[] | AdminOrderPagina>(`${this.apiUrl}/orders`, { params }),
    );
    return Array.isArray(res) ? { data: res, total: res.length, page: 1, limit: res.length } : res;
  }

  async obtenerOrdenPorId(id: number): Promise<AdminOrder> {
    return firstValueFrom(this.http.get<AdminOrder>(`${this.apiUrl}/orders/${id}`));
  }

  async obtenerHistorialOrden(id: number): Promise<AdminOrderStatusHistory[]> {
    return firstValueFrom(
      this.http.get<AdminOrderStatusHistory[]>(`${this.apiUrl}/orders/${id}/history`, { withCredentials: true }),
    );
  }

  async actualizarEstadoOrden(id: number, status: string): Promise<AdminOrder> {
    return firstValueFrom(this.http.patch<AdminOrder>(`${this.apiUrl}/orders/${id}/status`, { status }, { withCredentials: true }));
  }

  async descargarOrdenPdf(id: number): Promise<string> {
    // El backend devuelve HTML (text/html), no JSON: pedir responseType 'text'
    // evita que HttpClient intente parsear el DOCTYPE como JSON.
    const html = await firstValueFrom(
      this.http.get(`${this.apiUrl}/orders/${id}/pdf`, {
        withCredentials: true,
        responseType: 'text',
      }),
    );
    return html;
  }

  async cancelarOrden(id: number): Promise<{ message: string; order: AdminOrder }> {
    return firstValueFrom(this.http.post<{ message: string; order: AdminOrder }>(`${this.apiUrl}/orders/${id}/cancel`, {}, { withCredentials: true }));
  }

  /**
   * Reactiva una orden atascada. El backend verifica automáticamente el pago
   * en EnZona y, si está pagado, pasa la orden a paid, completa el pago y
   * re-deduce el stock. Si no está pagado responde 409; con `force: true` el
   * admin confirma manualmente el pago (override auditado).
   */
  async reactivarOrden(
    id: number,
    opciones?: { force?: boolean; reason?: string },
  ): Promise<{ orderId: number; status: string; paymentStatus: string; overridden?: boolean }> {
    return firstValueFrom(
      this.http.post<{ orderId: number; status: string; paymentStatus: string; overridden?: boolean }>(
        `${this.apiUrl}/orders/${id}/reactivate`,
        { force: opciones?.force === true, reason: opciones?.reason },
        { withCredentials: true },
      ),
    );
  }

  async enviarOrden(
    id: number,
    info: { trackingNumber?: string; carrier?: string; trackingUrl?: string; shippingCost?: number },
  ): Promise<AdminOrder> {
    return firstValueFrom(this.http.post<AdminOrder>(`${this.apiUrl}/orders/${id}/ship`, info, { withCredentials: true }));
  }

  async entregarOrden(id: number): Promise<AdminOrder> {
    return firstValueFrom(this.http.post<AdminOrder>(`${this.apiUrl}/orders/${id}/deliver`, {}, { withCredentials: true }));
  }

  // ── Documentos (papeles) de la orden ─────────────────────

  async listarDocumentosOrden(id: number): Promise<AdminOrderDocument[]> {
    return firstValueFrom(
      this.http.get<AdminOrderDocument[]>(`${this.apiUrl}/orders/${id}/documents`, { withCredentials: true }),
    );
  }

  async subirDocumentoOrden(
    id: number,
    tipo: TipoDocumentoOrden,
    archivo: File,
  ): Promise<AdminOrderDocument> {
    const formData = new FormData();
    formData.append('tipo', tipo);
    formData.append('file', archivo);
    return firstValueFrom(
      this.http.post<AdminOrderDocument>(`${this.apiUrl}/orders/${id}/documents`, formData, {
        withCredentials: true,
      }),
    );
  }

  /** Genera automáticamente un documento (papel) con los datos de la orden. */
  async generarDocumentoOrden(
    id: number,
    tipo: TipoDocumentoOrden,
  ): Promise<AdminOrderDocument> {
    return firstValueFrom(
      this.http.post<AdminOrderDocument>(
        `${this.apiUrl}/orders/${id}/documents/generar`,
        { tipo },
        { withCredentials: true },
      ),
    );
  }

  async eliminarDocumentoOrden(id: number, documentoId: string): Promise<{ message: string }> {
    return firstValueFrom(
      this.http.delete<{ message: string }>(
        `${this.apiUrl}/orders/${id}/documents/${documentoId}`,
        { withCredentials: true },
      ),
    );
  }

  /** URL de descarga directa (la auth viaja en la cookie de sesión). */
  urlDescargaDocumento(id: number, documentoId: string): string {
    return `${this.apiUrl}/orders/${id}/documents/${documentoId}/download`;
  }

  // ── Pagos / Reembolsos ───────────────────────────────────

  async obtenerPagoOrden(orderId: number): Promise<AdminOrderPayment | null> {
    const res = await firstValueFrom(
      this.http.get<{ found: boolean } & AdminOrderPayment>(`${this.apiUrl}/payments/order/${orderId}`, { withCredentials: true }),
    );
    return res?.found ? res as AdminOrderPayment : null;
  }

  async reembolsarPago(
    paymentId: number,
    reason?: string,
  ): Promise<{ paymentId: number; orderId: number; status: string; refunded: boolean; enzonaRefunded: boolean }> {
    return firstValueFrom(
      this.http.post<{ paymentId: number; orderId: number; status: string; refunded: boolean; enzonaRefunded: boolean }>(
        `${this.apiUrl}/payments/${paymentId}/refund`,
        reason ? { reason } : {},
        { withCredentials: true },
      ),
    );
  }

  async reembolsarPagoManual(
    paymentId: number,
    reference: string,
    reason?: string,
  ): Promise<{ paymentId: number; orderId: number; status: string; refunded: boolean; manual: boolean }> {
    return firstValueFrom(
      this.http.post<{ paymentId: number; orderId: number; status: string; refunded: boolean; manual: boolean }>(
        `${this.apiUrl}/payments/${paymentId}/refund/manual`,
        { reference, reason },
        { withCredentials: true },
      ),
    );
  }

  // ── Usuarios ──────────────────────────────────────────────

  async obtenerUsuarios(): Promise<AdminUser[]> {
    return firstValueFrom(this.http.get<AdminUser[]>(`${this.apiUrl}/admin/users`));
  }

  async cambiarRolUsuario(id: number, rol: string): Promise<AdminUser> {
    return firstValueFrom(this.http.patch<AdminUser>(`${this.apiUrl}/admin/users/${id}/rol`, { rol }, { withCredentials: true }));
  }

  async cambiarActivoUsuario(id: number, activo: boolean): Promise<AdminUser> {
    return firstValueFrom(this.http.patch<AdminUser>(`${this.apiUrl}/admin/users/${id}/activo`, { activo }, { withCredentials: true }));
  }

  /** Roles disponibles para asignar en el panel (incluye los 4 del sistema). */
  async obtenerRoles(): Promise<AdminRole[]> {
    return firstValueFrom(this.http.get<AdminRole[]>(`${this.apiUrl}/admin/roles`, { withCredentials: true }));
  }

  /** Invita a un usuario al panel: recibe un email con el enlace para definir su contraseña. */
  async invitarUsuario(datos: {
    nombre: string;
    email: string;
    rol: string;
    apellido?: string;
    telefono?: string;
  }): Promise<{ mensaje: string; email: string; rol: string }> {
    return firstValueFrom(
      this.http.post<{ mensaje: string; email: string; rol: string }>(
        `${this.apiUrl}/admin/users/invitar`,
        datos,
        { withCredentials: true },
      ),
    );
  }

  /** Reenvía la invitación a un usuario que todavía no definió su contraseña. */
  async reinvitarUsuario(id: number): Promise<{ mensaje: string; email: string }> {
    return firstValueFrom(
      this.http.post<{ mensaje: string; email: string }>(
        `${this.apiUrl}/admin/users/${id}/reinvitar`,
        {},
        { withCredentials: true },
      ),
    );
  }

  // ── CRM: Segmentación y export ───────────────────────────

  async obtenerClientesPaginados(params: {
    page?: number;
    limit?: number;
    segmento?: string;
    busqueda?: string;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<ClientePaginado> {
    const httpParams: Record<string, string> = {
      page: String(params.page ?? 1),
      limit: String(params.limit ?? 20),
    };
    if (params['segmento']) httpParams['segmento'] = params['segmento'];
    if (params['busqueda']) httpParams['busqueda'] = params['busqueda'];
    if (params['sortBy']) httpParams['sortBy'] = params['sortBy'];
    if (params['sortOrder']) httpParams['sortOrder'] = params['sortOrder'];
    return firstValueFrom(this.http.get<ClientePaginado>(`${this.apiUrl}/admin/users/clientes`, {
      params: httpParams,
      withCredentials: true,
    }));
  }

  async actualizarSegmentoCliente(id: number, segmento: string): Promise<AdminUser> {
    return firstValueFrom(this.http.patch<AdminUser>(`${this.apiUrl}/admin/users/${id}/segmento`, { segmento }, { withCredentials: true }));
  }

  async recalcularSegmentos(fechaInactividadDays?: number): Promise<string[]> {
    return firstValueFrom(this.http.post<string[]>(`${this.apiUrl}/admin/users/recalcular-segmento`, {
      fechaInactividadDays,
    }, { withCredentials: true }));
  }

  async exportarClientesCrmCsv(): Promise<void> {
    const res = await firstValueFrom(
      this.http.get(`${this.apiUrl}/admin/users/export/crm`, {
        withCredentials: true,
        responseType: 'blob',
      }),
    );
    const blob = new Blob([res as Blob], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientes-crm-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Cupones ───────────────────────────────────────────────

  async obtenerCupones(): Promise<AdminCoupon[]> {
    return firstValueFrom(this.http.get<AdminCoupon[]>(`${this.apiUrl}/coupons`, { withCredentials: true }));
  }

  async crearCupon(cupon: Partial<AdminCoupon>): Promise<AdminCoupon> {
    return firstValueFrom(this.http.post<AdminCoupon>(`${this.apiUrl}/coupons`, cupon, { withCredentials: true }));
  }

  async actualizarCupon(id: number, cupon: Partial<AdminCoupon>): Promise<AdminCoupon> {
    return firstValueFrom(this.http.patch<AdminCoupon>(`${this.apiUrl}/coupons/${id}`, cupon, { withCredentials: true }));
  }

  async eliminarCupon(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/coupons/${id}`, { withCredentials: true }));
  }

  // ── Inventario ────────────────────────────────────────────

  async obtenerInventario(): Promise<AdminInventoryItem[]> {
    return firstValueFrom(this.http.get<AdminInventoryItem[]>(`${this.apiUrl}/inventory`, { withCredentials: true }));
  }

  async sincronizarInventario(): Promise<{ message: string; timestamp: string }> {
    return firstValueFrom(this.http.post<{ message: string; timestamp: string }>(`${this.apiUrl}/inventory/sync`, {}, { withCredentials: true }));
  }

  async reintentarSyncOdoo(): Promise<{ message: string; timestamp: string }> {
    return firstValueFrom(this.http.post<{ message: string; timestamp: string }>(`${this.apiUrl}/inventory/retry-odoo`, {}, { withCredentials: true }));
  }

  // ── Auditoría ─────────────────────────────────────────────

  async obtenerAuditoria(filtros: AuditoriaFiltros = {}): Promise<AdminAuditEntry[]> {
    const params: Record<string, string> = {};
    if (filtros.accion) params['accion'] = filtros.accion;
    if (filtros.resultado) params['resultado'] = filtros.resultado;
    if (filtros.usuarioId) params['usuarioId'] = String(filtros.usuarioId);
    if (filtros.desde) params['desde'] = filtros.desde;
    if (filtros.hasta) params['hasta'] = filtros.hasta;
    if (filtros.limit) params['limit'] = String(filtros.limit);
    return firstValueFrom(
      this.http.get<AdminAuditEntry[]>(`${this.apiUrl}/admin/audit`, {
        params,
        withCredentials: true,
      }),
    );
  }

  // ── Tasas de cambio ──────────────────────────────────────

  async obtenerTasas(): Promise<ExchangeRateItem[]> {
    return firstValueFrom(this.http.get<ExchangeRateItem[]>(`${this.apiUrl}/exchange-rates`));
  }

  async crearTasa(tasa: { fromCurrency: string; toCurrency: string; rate: number }): Promise<ExchangeRateItem> {
    return firstValueFrom(this.http.post<ExchangeRateItem>(`${this.apiUrl}/exchange-rates`, tasa, { withCredentials: true }));
  }

  async eliminarTasa(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/exchange-rates/${id}`, { withCredentials: true }));
  }

  // ── Reseñas (moderación) ──────────────────────────────────

  async obtenerTodasResenas(): Promise<AdminReview[]> {
    return firstValueFrom(this.http.get<AdminReview[]>(`${this.apiUrl}/reviews`, { withCredentials: true }));
  }

  async obtenerResenasProducto(productId: number): Promise<AdminReview[]> {
    return firstValueFrom(this.http.get<AdminReview[]>(`${this.apiUrl}/reviews/product/${productId}`));
  }

  async eliminarResena(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/reviews/${id}`, { withCredentials: true }));
  }

  // ── Puntos de recogida (admin) ────────────────────────────

  async obtenerPuntosRecogidaTodos(): Promise<AdminPickupLocation[]> {
    return firstValueFrom(this.http.get<AdminPickupLocation[]>(`${this.apiUrl}/pickup-locations/all`, { withCredentials: true }));
  }

  async crearPuntoRecogida(punto: Partial<AdminPickupLocation>): Promise<AdminPickupLocation> {
    return firstValueFrom(this.http.post<AdminPickupLocation>(`${this.apiUrl}/pickup-locations`, punto, { withCredentials: true }));
  }

  async actualizarPuntoRecogida(id: number, punto: Partial<AdminPickupLocation>): Promise<AdminPickupLocation> {
    return firstValueFrom(this.http.patch<AdminPickupLocation>(`${this.apiUrl}/pickup-locations/${id}`, punto, { withCredentials: true }));
  }

  // ── Zonas de envío (admin) ───────────────────────────────

  async obtenerZonasEnvio(incluirInactivas = true): Promise<AdminShippingZone[]> {
    const params = { incluirInactivas: String(incluirInactivas) };
    return firstValueFrom(this.http.get<AdminShippingZone[]>(`${this.apiUrl}/envios/zonas`, { params, withCredentials: true }));
  }

  async crearZonaEnvio(zona: Partial<AdminShippingZone>): Promise<AdminShippingZone> {
    return firstValueFrom(this.http.post<AdminShippingZone>(`${this.apiUrl}/envios/zonas`, zona, { withCredentials: true }));
  }

  async actualizarZonaEnvio(id: number, zona: Partial<AdminShippingZone>): Promise<AdminShippingZone> {
    return firstValueFrom(this.http.patch<AdminShippingZone>(`${this.apiUrl}/envios/zonas/${id}`, zona, { withCredentials: true }));
  }

  async eliminarZonaEnvio(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/envios/zonas/${id}`, { withCredentials: true }));
  }

  // ── Localidades de envío (admin) ─────────────────────────

  async obtenerLocalidadesEnvio(incluirInactivas = true): Promise<AdminShippingLocalidad[]> {
    const params = { incluirInactivas: String(incluirInactivas) };
    return firstValueFrom(this.http.get<AdminShippingLocalidad[]>(`${this.apiUrl}/envios/localidades`, { params, withCredentials: true }));
  }

  async crearLocalidadEnvio(localidad: Partial<AdminShippingLocalidad>): Promise<AdminShippingLocalidad> {
    return firstValueFrom(this.http.post<AdminShippingLocalidad>(`${this.apiUrl}/envios/localidades`, localidad, { withCredentials: true }));
  }

  async actualizarLocalidadEnvio(id: number, localidad: Partial<AdminShippingLocalidad>): Promise<AdminShippingLocalidad> {
    return firstValueFrom(this.http.patch<AdminShippingLocalidad>(`${this.apiUrl}/envios/localidades/${id}`, localidad, { withCredentials: true }));
  }

  async eliminarLocalidadEnvio(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/envios/localidades/${id}`, { withCredentials: true }));
  }

  // ── Exportación CSV ──────────────────────────────────────

  async exportarOrdenesCsv(tipo: 'ventas' | 'facturas' = 'ventas'): Promise<string> {
    const res = await firstValueFrom(
      this.http.get(`${this.apiUrl}/orders/export/csv?tipo=${tipo}`, {
        withCredentials: true,
        responseType: 'text',
        headers: { 'Accept': 'text/csv' },
      }),
    );
    return res as string;
  }

  async exportarInventarioCsv(): Promise<string> {
    const res = await firstValueFrom(
      this.http.get(`${this.apiUrl}/inventory/export/csv`, {
        withCredentials: true,
        responseType: 'text',
        headers: { 'Accept': 'text/csv' },
      }),
    );
    return res as string;
  }

  // ── Dashboard Stats API ─────────────────────────────────────

  async obtenerResumenKpis(): Promise<ResumenKpis> {
    return firstValueFrom(this.http.get<ResumenKpis>(`${this.apiUrl}/stats/summary`, {
      withCredentials: true,
    }));
  }

  async obtenerClientesKpis(): Promise<ClientesKpis> {
    return firstValueFrom(this.http.get<ClientesKpis>(`${this.apiUrl}/admin/users/kpi`, {
      withCredentials: true,
    }));
  }

  async exportarClientesCsv(): Promise<string> {
    const res = await firstValueFrom(
      this.http.get(`${this.apiUrl}/admin/users/export`, {
        withCredentials: true,
        responseType: 'text',
        headers: { 'Accept': 'text/csv' },
      }),
    );
    return res as string;
  }

  async obtenerIngresosMensuales(meses = 12): Promise<MonthlyRevenuePoint[]> {
    return firstValueFrom(this.http.get<MonthlyRevenuePoint[]>(`${this.apiUrl}/stats/revenue-monthly?months=${meses}`, {
      withCredentials: true,
    }));
  }

  async obtenerEmbudoConversion(dias = 30): Promise<EmbudoConversion> {
    return firstValueFrom(this.http.get<EmbudoConversion>(`${this.apiUrl}/stats/funnel?days=${dias}`, {
      withCredentials: true,
    }));
  }

  async obtenerTopCategorias(limite = 10): Promise<TopCategory[]> {
    return firstValueFrom(this.http.get<TopCategory[]>(`${this.apiUrl}/stats/top-categories?limit=${limite}`, {
      withCredentials: true,
    }));
  }

  /** Descarga un CSV desde el contenido en texto plano. */
  static descargarCsv(contenido: string, nombreArchivo: string): void {
    const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Dashboard Stats ─────────────────────────────────────────

  async obtenerIngresos(dias = 7): Promise<RevenueDataPoint[]> {
    return firstValueFrom(this.http.get<RevenueDataPoint[]>(`${this.apiUrl}/stats/revenue?days=${dias}`, { withCredentials: true }));
  }

  async obtenerOrdenesPorEstado(): Promise<OrdersByStatus> {
    return firstValueFrom(this.http.get<OrdersByStatus>(`${this.apiUrl}/stats/orders-by-status`, { withCredentials: true }));
  }

  async obtenerTopProductos(limite = 5): Promise<TopProduct[]> {
    return firstValueFrom(this.http.get<TopProduct[]>(`${this.apiUrl}/stats/top-products?limit=${limite}`, { withCredentials: true }));
  }

  async obtenerAlertasStockBajo(): Promise<LowStockAlert[]> {
    return firstValueFrom(this.http.get<LowStockAlert[]>(`${this.apiUrl}/inventory/low-stock`, { withCredentials: true }));
  }

  // ── Contabilidad (comprobantes → Odoo) ───────────────────

  async obtenerResumenContabilidad(): Promise<ContabilidadResumen> {
    return firstValueFrom(
      this.http.get<ContabilidadResumen>(`${this.apiUrl}/contabilidad/resumen`, {
        withCredentials: true,
      }),
    );
  }

  async listarComprobantesOrden(orderId: number): Promise<ComprobanteContable[]> {
    return firstValueFrom(
      this.http.get<ComprobanteContable[]>(`${this.apiUrl}/orders/${orderId}/comprobantes`, {
        withCredentials: true,
      }),
    );
  }

  async reintentarComprobante(orderId: number, comprobanteId: number): Promise<ComprobanteContable> {
    return firstValueFrom(
      this.http.post<ComprobanteContable>(
        `${this.apiUrl}/contabilidad/comprobantes/${orderId}/${comprobanteId}/reintentar`,
        {},
        { withCredentials: true },
      ),
    );
  }

  // ── Conciliación EnZona ──────────────────────────────────

  /** Sube el Excel mensual de EnZona y ejecuta la conciliación. */
  async subirExcelConciliacion(archivo: File): Promise<ConciliacionTotales> {
    const formulario = new FormData();
    formulario.append('archivo', archivo, archivo.name);
    return firstValueFrom(
      this.http.post<ConciliacionTotales>(`${this.apiUrl}/admin/conciliacion/subir`, formulario, {
        withCredentials: true,
      }),
    );
  }

  async obtenerHistorialConciliacion(): Promise<ConciliacionRun[]> {
    return firstValueFrom(
      this.http.get<ConciliacionRun[]>(`${this.apiUrl}/admin/conciliacion/historial`, {
        withCredentials: true,
      }),
    );
  }

  async obtenerDetalleConciliacion(id: number): Promise<ConciliacionRun> {
    return firstValueFrom(
      this.http.get<ConciliacionRun>(`${this.apiUrl}/admin/conciliacion/historial/${id}`, {
        withCredentials: true,
      }),
    );
  }

  /** Descarga el .xlsx con el resumen y las diferencias por categoría. */
  async exportarConciliacion(id: number): Promise<void> {
    const res = await firstValueFrom(
      this.http.get(`${this.apiUrl}/admin/conciliacion/historial/${id}/exportar`, {
        withCredentials: true,
        responseType: 'blob',
      }),
    );
    const blob = new Blob([res as Blob], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conciliacion_${id}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Resolución de nombres (evita cruzar tablas a mano) ────
  //
  // Los DTOs de órdenes, inventario y auditoría solo traen IDs. Estos helpers
  // cachean las listas ya disponibles y exponen un mapa id → nombre legible,
  // de modo que las vistas muestran "Ana Pérez" en lugar de "Usuario #7".

  private usuariosMapaPromise: Promise<Map<number, AdminUser>> | null = null;
  private productosMapaPromise: Promise<Map<number, AdminProduct>> | null = null;

  async obtenerUsuariosMapa(): Promise<Map<number, AdminUser>> {
    if (!this.usuariosMapaPromise) {
      this.usuariosMapaPromise = this.obtenerUsuarios()
        .then(list => new Map(list.map(u => [u.id, u])))
        .catch(err => {
          this.usuariosMapaPromise = null;
          throw err;
        });
    }
    return this.usuariosMapaPromise;
  }

  async obtenerProductosMapa(): Promise<Map<number, AdminProduct>> {
    if (!this.productosMapaPromise) {
      this.productosMapaPromise = this.obtenerProductos()
        .then(list => new Map(list.map(p => [p.id, p])))
        .catch(err => {
          this.productosMapaPromise = null;
          throw err;
        });
    }
    return this.productosMapaPromise;
  }

  /** Invalida las cachés de nombres tras una mutación. */
  invalidarCacheNombres(): void {
    this.usuariosMapaPromise = null;
    this.productosMapaPromise = null;
  }

  // ── QR estático del comercio ─────────────────────────────

  async obtenerConfigQRStatico(): Promise<QRStaticoConfig> {
    return firstValueFrom(
      this.http.get<QRStaticoConfig>(`${this.apiUrl}/payments/qr/statico/config`, { withCredentials: true }),
    );
  }

  async obtenerPendientesQRStatico(): Promise<PagoQRStatico[]> {
    const res = await firstValueFrom(
      this.http.get<{ data: PagoQRStatico[] }>(`${this.apiUrl}/payments/qr/statico/pendientes`, { withCredentials: true }),
    );
    return res?.data ?? [];
  }

  async obtenerRecientesQRStatico(): Promise<PagoQRStatico[]> {
    const res = await firstValueFrom(
      this.http.get<{ data: PagoQRStatico[] }>(`${this.apiUrl}/payments/qr/statico/recientes`, { withCredentials: true }),
    );
    return res?.data ?? [];
  }

  async asignarPagoQRStatico(
    id: number,
    orderId: number,
    force = false,
  ): Promise<{ paymentId: number; orderId: number; status: string }> {
    return firstValueFrom(
      this.http.post<{ paymentId: number; orderId: number; status: string }>(
        `${this.apiUrl}/payments/qr/statico/${id}/asignar`,
        { orderId, force },
        { withCredentials: true },
      ),
    );
  }

  async ignorarPagoQRStatico(id: number, reason?: string): Promise<{ id: number; status: string }> {
    return firstValueFrom(
      this.http.post<{ id: number; status: string }>(
        `${this.apiUrl}/payments/qr/statico/${id}/ignorar`,
        { reason },
        { withCredentials: true },
      ),
    );
  }

  static nombreUsuario(u: AdminUser | undefined, userId: number): string {
    if (!u) return `Usuario #${userId}`;
    const completo = [u.nombre, u.apellido].filter(Boolean).join(' ').trim();
    return completo || u.email || `Usuario #${userId}`;
  }
}
