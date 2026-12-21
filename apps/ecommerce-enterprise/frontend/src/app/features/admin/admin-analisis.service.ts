import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';
import { firstValueFrom } from 'rxjs';

export interface PeriodoRango {
  desde: string;
  hasta: string;
}

export interface KpiComparativo {
  clave: string;
  actual: number;
  anterior: number;
  interanual: number | null;
  variacionPct: number | null;
  variacionYoYPct: number | null;
}

export interface PuntoSerieComparada {
  etiqueta: string;
  actual: number;
  anterior: number;
}

export interface PuntoSerieMensual {
  mes: string;
  actual: number;
  interanual: number;
}

export interface DesgloseComparado {
  clave: string;
  etiqueta: string;
  actual: number;
  anterior: number;
  pedidosActual: number;
  pedidosAnterior: number;
  unidadesActual?: number;
  unidadesAnterior?: number;
  variacionPct: number | null;
}

export interface MargenCategoria {
  categoria: string;
  ingresos: number;
  costo: number;
  margen: number;
  margenPct: number | null;
  unidades: number;
  coberturaCoste: number;
}

export interface AnalisisComparativas {
  periodo: { dias: number; actual: PeriodoRango; anterior: PeriodoRango; interanual: PeriodoRango };
  kpis: KpiComparativo[];
  serieDiaria: PuntoSerieComparada[];
  serieMensual: PuntoSerieMensual[];
  porLocalidad: DesgloseComparado[];
  porMetodoPago: DesgloseComparado[];
  porCategoria: DesgloseComparado[];
  porProducto: DesgloseComparado[];
  margenPorCategoria: MargenCategoria[];
}

export interface ClienteTop {
  userId: number;
  nombre: string | null;
  email: string | null;
  pedidos: number;
  totalGastado: number;
  ticketPromedio: number;
  ultimaCompra: string;
}

export interface ClienteRiesgo {
  userId: number;
  nombre: string | null;
  email: string | null;
  pedidos: number;
  totalGastado: number;
  ultimaCompra: string;
  diasSinComprar: number;
}

export interface CohorteMes {
  cohorte: string;
  clientes: number;
  retencion: number[];
}

export interface AnalisisClientes {
  totalClientes: number;
  nuevos: number;
  recurrentes: number;
  tasaRecompra: number;
  pedidosPorCliente: number;
  medianaDiasEntreCompras: number | null;
  nuevosPeriodo: number;
  nuevosPeriodoAnterior: number;
  cohortes: CohorteMes[];
  topClientes: ClienteTop[];
  enRiesgo: ClienteRiesgo[];
}

export interface CuponDetalle {
  code: string;
  usos: number;
  ingresos: number;
  descuento: number;
  descuentoMedioPct: number;
  ticketPromedio: number;
  tasaCancelacion: number;
}

export interface AnalisisCupones {
  pedidosConCupon: number;
  tasaUso: number;
  descuentoTotal: number;
  descuentoPromedio: number;
  ticketConCupon: number;
  ticketSinCupon: number;
  pedidosEnvioGratis: number;
  ingresoEnvioGratis: number;
  cupones: CuponDetalle[];
}

export interface PagoMetodo {
  metodo: string;
  pagos: number;
  completados: number;
  fallidos: number;
  pendientes: number;
  reembolsados: number;
  tasaExito: number;
  montoCompletado: number;
  montoReembolsado: number;
}

export interface AnalisisPagos {
  pagos: number;
  completados: number;
  fallidos: number;
  pendientes: number;
  reembolsados: number;
  tasaExito: number;
  montoCompletado: number;
  montoReembolsado: number;
  tiempoMedioConfirmacionMin: number | null;
  pendientesVerificacion: number;
  qrEstatico: { pendientes: number; asignados: number; ignorados: number; montoPendiente: number };
  porMetodo: PagoMetodo[];
}

export interface ProductoStock {
  productId: number;
  nombre: string;
  categoria: string | null;
  stockDisponible: number;
  stockReservado: number;
  stockMinimo: number;
  vendidos30d: number;
  coberturaDias: number | null;
  valorPrecio: number;
  valorCosto: number;
  margenPct: number | null;
  sinCoste: boolean;
  estado: 'agotado' | 'bajo' | 'ok';
}

export interface RotacionCategoria {
  categoria: string;
  unidadesVendidas: number;
  stock: number;
  rotacion: number | null;
  coberturaDias: number | null;
}

export interface AnalisisStock {
  skus: number;
  activos: number;
  agotados: number;
  stockBajo: number;
  unidadesDisponibles: number;
  unidadesReservadas: number;
  valorPrecio: number;
  valorCosto: number;
  coberturaCoste: number;
  sinVentas30d: number;
  sinVentas60d: number;
  sinVentas90d: number;
  coberturaDiasGlobal: number | null;
  productos: ProductoStock[];
  rotacionPorCategoria: RotacionCategoria[];
}

export interface AnalisisInsight {
  id: string;
  severidad: 'info' | 'warning' | 'critical';
  titulo: string;
  detalle: string;
  valor: number | null;
  variacionPct: number | null;
  enlace: string;
}

export interface ProveedorVentas {
  proveedor: string;
  productos: number;
  pedidos: number;
  unidades: number;
  ingresos: number;
  costo: number;
  margen: number;
  margenPct: number | null;
  coberturaCoste: number;
}

export interface AnalisisProveedores {
  proveedores: ProveedorVentas[];
  totales: {
    proveedores: number;
    ingresos: number;
    costo: number;
    margen: number;
    ingresosSinProveedor: number;
    unidadesSinProveedor: number;
  };
}

export interface CompraProveedor {
  proveedor: string;
  supplierId: number | null;
  moneda: string;
  compras: number;
  lineas: number;
  unidadesCompradas: number;
  productos: number;
  ultimaCompra: string | null;
  unidadesVendidas: number;
  coberturaVenta: number | null;
}

export interface AnalisisComprasProveedores {
  periodo: PeriodoRango;
  compras: CompraProveedor[];
  totales: {
    monedas: Array<{ moneda: string; total: number }>;
    lineas: number;
    proveedores: number;
    ultimaCompra: string | null;
  };
}

export interface SnapshotResumen {
  id: number;
  etiqueta: string | null;
  dias: number;
  desde: string;
  hasta: string;
  createdAt: string;
  kpis: Record<string, unknown>;
}

export type SeccionAnalisis = 'comparativas' | 'clientes' | 'cupones' | 'pagos' | 'stock' | 'proveedores';

@Injectable({ providedIn: 'root' })
export class AdminAnalisisService {
  private readonly apiUrl = environment.apiUrl;
  private readonly http = inject(HttpClient);

  async obtenerComparativas(days = 30): Promise<AnalisisComparativas> {
    return firstValueFrom(
      this.http.get<AnalisisComparativas>(`${this.apiUrl}/analytics/comparison`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerClientes(days = 90): Promise<AnalisisClientes> {
    return firstValueFrom(
      this.http.get<AnalisisClientes>(`${this.apiUrl}/analytics/customers`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerCupones(days = 90): Promise<AnalisisCupones> {
    return firstValueFrom(
      this.http.get<AnalisisCupones>(`${this.apiUrl}/analytics/coupons`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerPagos(days = 30): Promise<AnalisisPagos> {
    return firstValueFrom(
      this.http.get<AnalisisPagos>(`${this.apiUrl}/analytics/payments`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerStock(days = 30): Promise<AnalisisStock> {
    return firstValueFrom(
      this.http.get<AnalisisStock>(`${this.apiUrl}/analytics/stock`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerInsights(days = 30): Promise<AnalisisInsight[]> {
    return firstValueFrom(
      this.http.get<AnalisisInsight[]>(`${this.apiUrl}/analytics/insights`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerProveedores(days = 30): Promise<AnalisisProveedores> {
    return firstValueFrom(
      this.http.get<AnalisisProveedores>(`${this.apiUrl}/analytics/suppliers`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async obtenerComprasProveedores(days = 90): Promise<AnalisisComprasProveedores> {
    return firstValueFrom(
      this.http.get<AnalisisComprasProveedores>(`${this.apiUrl}/analytics/supplier-purchases`, {
        params: { days },
        withCredentials: true,
      }),
    );
  }

  async crearSnapshot(etiqueta: string | undefined, dias: number): Promise<SnapshotResumen> {
    return firstValueFrom(
      this.http.post<SnapshotResumen>(
        `${this.apiUrl}/analytics/snapshots`,
        { etiqueta, dias },
        { withCredentials: true },
      ),
    );
  }

  async listarSnapshots(): Promise<SnapshotResumen[]> {
    return firstValueFrom(
      this.http.get<SnapshotResumen[]>(`${this.apiUrl}/analytics/snapshots`, { withCredentials: true }),
    );
  }

  async eliminarSnapshot(id: number): Promise<{ id: number; eliminado: boolean }> {
    return firstValueFrom(
      this.http.delete<{ id: number; eliminado: boolean }>(`${this.apiUrl}/analytics/snapshots/${id}`, {
        withCredentials: true,
      }),
    );
  }
}
