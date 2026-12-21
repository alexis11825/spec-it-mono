import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';
import { firstValueFrom } from 'rxjs';

export interface RevenueDataPoint {
  date: string;
  revenue: number;
  orderCount: number;
}

export interface OrdersByStatus {
  draft: number;
  confirmed: number;
  paid: number;
  cancelled: number;
}

export interface TopProduct {
  productId: number;
  nombre: string;
  totalVendido: number;
  ingresos: number;
}

export interface TicketPromedioDataPoint {
  date: string;
  ticketPromedio: number;
}

export interface VentasPorLocalidad {
  localidad: string;
  ordenes: number;
  ingresos: number;
}

export interface VentasPorMetodoPago {
  metodoPago: string;
  ordenes: number;
  ingresos: number;
}

export interface PedidosPorTipoEnvio {
  tipo: string;
  pedidos: number;
}

export interface EnviosPorLocalidad {
  localidad: string;
  pedidos: number;
  enviados: number;
  entregados: number;
  tasaEntrega: number;
  diasEntrega: number | null;
}

export interface MetricasEnvio {
  pedidos: number;
  enTransito: number;
  entregados: number;
  pendientesEnvio: number;
  pendientesEnvio48h: number;
  tasaEntrega: number;
  medianaEntregaDias: number | null;
  ingresoEnvio: number;
  pedidosEnvioGratis: number;
  porTipo: PedidosPorTipoEnvio[];
  porLocalidad: EnviosPorLocalidad[];
}

@Injectable({ providedIn: 'root' })
export class AdminStatsService {
  private readonly http = inject(HttpClient);

  async obtenerIngresos(days = 7): Promise<RevenueDataPoint[]> {
    return firstValueFrom(this.http.get<RevenueDataPoint[]>(`${environment.apiUrl}/stats/revenue`, { params: { days } }));
  }

  async obtenerOrdenesPorEstado(): Promise<OrdersByStatus> {
    return firstValueFrom(this.http.get<OrdersByStatus>(`${environment.apiUrl}/stats/orders-by-status`));
  }

  async obtenerTopProductos(limit = 5): Promise<TopProduct[]> {
    return firstValueFrom(this.http.get<TopProduct[]>(`${environment.apiUrl}/stats/top-products`, { params: { limit } }));
  }

  async obtenerTicketPromedio(days = 7): Promise<TicketPromedioDataPoint[]> {
    return firstValueFrom(this.http.get<TicketPromedioDataPoint[]>(`${environment.apiUrl}/stats/ticket-average`, { params: { days } }));
  }

  async obtenerVentasPorLocalidad(): Promise<VentasPorLocalidad[]> {
    return firstValueFrom(this.http.get<VentasPorLocalidad[]>(`${environment.apiUrl}/stats/sales-by-locality`));
  }

  async obtenerVentasPorMetodoPago(): Promise<VentasPorMetodoPago[]> {
    return firstValueFrom(this.http.get<VentasPorMetodoPago[]>(`${environment.apiUrl}/stats/sales-by-payment-method`));
  }

  async obtenerMetricasEnvio(days = 30): Promise<MetricasEnvio> {
    return firstValueFrom(
      this.http.get<MetricasEnvio>(`${environment.apiUrl}/stats/shipping`, { params: { days } })
    );
  }
}