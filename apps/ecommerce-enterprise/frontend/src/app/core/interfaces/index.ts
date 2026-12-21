// ─── Producto ───────────────────────────────────────────────
export type EtiquetaProducto = 'oferta' | 'nuevo' | 'popular';

export interface IProducto {
  id: number;
  nombre: string;
  descripcion: string;
  precio: number;
  precioOriginal?: number;
  currency?: string;
  stock: number;
  stockDisponible?: number;
  imagen?: string;
  imagenes?: string[];
  categoria?: string;
  calificacion?: number;
  etiqueta?: EtiquetaProducto;
  especificaciones?: Record<string, string>;
  resenas?: IResenaProducto[];
  numResenas?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface IResenaProducto {
  id: number;
  usuarioId: number;
  nombreUsuario: string;
  calificacion: number;
  comentario: string;
  createdAt: string;
}

// ─── Carrito ────────────────────────────────────────────────
export interface IItemCarrito {
  producto: IProducto;
  cantidad: number;
}

export interface ICarrito {
  id?: number;
  items: IItemCarrito[];
  total: number;
  currency?: string;
  cantidadItems: number;
}

// ─── Usuario ────────────────────────────────────────────────
export interface IUsuario {
  id: number;
  email: string;
  nombre: string;
  apellido?: string;
  telefono?: string;
  avatar?: string;
  rol: 'customer' | 'admin';
  mfaEnabled?: boolean;
  monedaPreferida?: string;
  idiomaPreferido?: string;
  notificacionesEmail?: boolean;
  notificacionesOrdenes?: boolean;
  direcciones?: IDireccionUsuario[];
  emailVerificado?: boolean;
  createdAt?: string;
}

export interface IDireccionUsuario {
  alias: string;
  calle: string;
  numero?: string;
  entreCalles?: string;
  municipio?: string;
  ciudad?: string;
  provincia: string;
  codigoPostal?: string;
  pais?: string;
  nombreDestinatario?: string;
  telefono?: string;
  carnetIdentidad?: string;
}

// ─── Autenticación ───────────────────────────────────────────
export interface IRespuestaAuth {
  access_token: string;
  refresh_token: string;
  usuario: IUsuario;
  expiresIn?: number;
}

export interface ISolicitudLogin {
  email: string;
  password: string;
}

export interface ISolicitudRegistro {
  email: string;
  password: string;
  nombre: string;
  apellido?: string;
  telefono?: string;
}

// ─── Orden ───────────────────────────────────────────────────
export type EstadoOrden = 'draft' | 'confirmed' | 'pending_verification' | 'paid' | 'shipped' | 'delivered' | 'cancelled';

export type FiltroOrden = 'todas' | EstadoOrden;

export interface IOrden {
  id: number;
  usuarioId?: number;
  items: IItemOrden[];
  total: number;
  status: EstadoOrden;
  currency?: string;
  direccionEnvio?: IDireccion;
  tipoEnvio?: TipoEnvio;
  puntoRecogidaId?: number;
  puntoRecogida?: IPuntoRecogida;
  metodoPago?: string;
  trackingUrl?: string;
  /** Número de guía asignado al marcar la orden como enviada. */
  trackingNumber?: string | null;
  /** Mensajería transportista. */
  carrier?: string | null;
  /** Fecha en que la orden salió hacia el cliente. */
  shippedAt?: string | null;
  /** Fecha en que la orden fue entregada. */
  deliveredAt?: string | null;
  /** Costo de envío persistido en la orden (moneda de la orden). */
  shippingCost?: number;
  /** Descuento validado por el servidor al aplicar el cupón (moneda de la orden). */
  discountAmount?: number;
  discountPercent?: number;
  /** Notas de entrega guardadas con la orden. */
  notas?: string | null;
  createdAt: string;
  updatedAt?: string;
}

/** Estado del envío que expone la página pública de seguimiento. */
export type EstadoPublicoEnvio =
  | 'en_preparacion'
  | 'en_camino'
  | 'entregado'
  | 'cancelado'
  | 'reembolsado';

/**
 * Datos públicos de un envío. El backend sólo devuelve esto: nunca email,
 * dirección ni importes del pedido.
 */
export interface ISeguimientoPublico {
  codigo: string;
  estado: EstadoPublicoEnvio;
  transportista: string | null;
  fechaEnvio: string | null;
  fechaEntrega: string | null;
  actualizadoEl: string;
}

/** Papel adjunto a una orden (lista de empaque, manifiesto, comprobante…). */
export type TipoDocumentoOrden =
  | 'lista_empaque'
  | 'factura'
  | 'manifiesto'
  | 'comprobante_entrega'
  | 'otro';

export interface IOrdenDocumento {
  id: string;
  orderId: number;
  tipo: TipoDocumentoOrden;
  nombre: string;
  mime: string;
  tamanio: number;
  creadoEn: string;
}

export interface IItemOrden {
  productId: number;
  productName?: string;
  nombre?: string;
  quantity: number;
  price: number;
  currency?: string;
  subtotal?: number;
}

export interface ICrearOrdenPayload {
  items: { productId: number; quantity: number; price: number }[];
  currency?: string;
  direccionEnvio?: IDireccion;
  tipoEnvio?: TipoEnvio;
  puntoRecogidaId?: number;
  metodoPago?: string;
  notas?: string;
  couponCode?: string;
  discountPercent?: number;
  discountAmount?: number;
  freeShipping?: boolean;
  /** Costo de envío cotiado en CUP, re-cotizado por el servidor antes de persistirlo. */
  shippingCost?: number;
}

// ─── Dirección ──────────────────────────────────────────────
export type TipoEnvio = 'domicilio' | 'recogida';

export interface IDireccion {
  calle: string;
  numero: string;
  entreCalles: string;
  municipio: string;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
  pais: string;
  /** Método de envío que habilita la zona de la provincia (M6); viaja en `direccion_envio` (jsonb). */
  metodoEnvio?: string;
  nombreDestinatario?: string;
  telefono?: string;
  carnetIdentidad?: string;
}

export interface IPuntoRecogida {
  id: number;
  nombre: string;
  direccion: string;
  municipio: string;
  provincia: string;
  activo: boolean;
  horario?: string;
  telefono?: string;
}

export const PROVINCIAS_CUBA = [
  'Pinar del Río',
  'Artemisa',
  'La Habana',
  'Mayabeque',
  'Matanzas',
  'Villa Clara',
  'Cienfuegos',
  'Sancti Spíritus',
  'Ciego de Ávila',
  'Camagüey',
  'Las Tunas',
  'Holguín',
  'Granma',
  'Santiago de Cuba',
  'Guantánamo',
  'Isla de la Juventud',
] as const;

export type ProvinciaCuba = (typeof PROVINCIAS_CUBA)[number];

// ─── Paginación ─────────────────────────────────────────────
export interface IRespuestaPaginada<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

// ─── Filtros de catálogo ────────────────────────────────────
export interface IFiltrosCatalogo {
  categoria?: string;
  precioMin?: number;
  precioMax?: number;
  busqueda?: string;
  ordenar?: string;
  pagina?: number;
  porPagina?: number;
}
