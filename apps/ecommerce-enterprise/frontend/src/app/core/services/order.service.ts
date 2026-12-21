import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OdooHttpService } from './odoo-http.service';
import { AuthService } from './auth.service';
import { ExchangeRateService, CurrencyCode } from './exchange-rate.service';
import { IOrden, IItemOrden, ICrearOrdenPayload, IItemCarrito, IDireccion, TipoEnvio, IPuntoRecogida, IOrdenDocumento } from '../interfaces';
import { environment } from '@environments/environment';
import { ICupon } from './cart.service';
import { TranslationService } from '../i18n';
import { claveDeOrden, firmaDeCompra, rotarClaveOrden } from './order-idempotency';

type Orden = IOrden;
type ItemCarrito = IItemCarrito;

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly _ordenes = signal<Orden[]>([]);
  private readonly _cargando = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly ordenes = this._ordenes.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly error = this._error.asReadonly();

  private readonly t = inject(TranslationService);
  private readonly odooHttp = inject(OdooHttpService);
  private readonly exchangeRate = inject(ExchangeRateService);
  private readonly authService = inject(AuthService);

  async crearOrden(items: ItemCarrito[], extras?: { direccionEnvio?: IDireccion; metodoPago?: string; notas?: string; currency?: string; cupon?: ICupon | null; tipoEnvio?: TipoEnvio; puntoRecogidaId?: number; shippingCost?: number; duplicarId?: string | number }): Promise<Orden | null> {
    this._cargando.set(true);
    this._error.set(null);
    try {
      const userId = this.authService.usuario()?.id;

      const currency: CurrencyCode = (extras?.currency as CurrencyCode) || 'CUP';

      const subtotalCUP = items.reduce((sum, i) => sum + i.producto.precio * i.cantidad, 0);
      const cupon = extras?.cupon;
      const discountPercent = cupon?.descuento ?? 0;
      const discountAmount = cupon ? subtotalCUP * (cupon.descuento / 100) : 0;
      const freeShipping = cupon?.freeShipping ?? false;

      // Convertir precios de CUP a la moneda seleccionada
      const payload: ICrearOrdenPayload & { userId?: number } = {
        items: items.map(i => {
          const precioCUP = Number(i.producto.precio);
          const precioConvertido = currency === 'CUP'
            ? precioCUP
            : this.exchangeRate.convertirSync(precioCUP, 'CUP', currency);
          return {
            productId: Number(i.producto.id),
            quantity: Number(i.cantidad),
            price: precioConvertido,
          };
        }),
        ...(currency !== 'CUP' && { currency }),
        ...(userId && { userId }),
        ...(extras?.direccionEnvio && { direccionEnvio: extras.direccionEnvio }),
        ...(extras?.metodoPago && { metodoPago: extras.metodoPago }),
        ...(extras?.notas && { notas: extras.notas }),
        ...(extras?.tipoEnvio && { tipoEnvio: extras.tipoEnvio }),
        ...(extras?.puntoRecogidaId && { puntoRecogidaId: extras.puntoRecogidaId }),
        ...(extras?.shippingCost !== undefined && {
          shippingCost: currency === 'CUP'
            ? extras.shippingCost
            : this.exchangeRate.convertirSync(extras.shippingCost, 'CUP', currency),
        }),
        ...(cupon && {
          couponCode: cupon.codigo,
          discountPercent,
          discountAmount: currency === 'CUP' ? discountAmount : this.exchangeRate.convertirSync(discountAmount, 'CUP', currency),
          freeShipping,
        }),
      };
      const firma = firmaDeCompra({
        userId,
        currency,
        metodoPago: extras?.metodoPago,
        tipoEnvio: extras?.tipoEnvio,
        puntoRecogidaId: extras?.puntoRecogidaId,
        shippingCost: extras?.shippingCost,
        couponCode: cupon?.codigo,
        duplicarId: extras?.duplicarId,
        items: payload.items,
      });

      // La misma firma reutiliza la clave: una recarga o un doble submit
      // devuelve la misma orden en vez de crear otra (y otro pago).
      const orden = await this.enviarOrden(payload, claveDeOrden(firma)).catch(async (err: any) => {
        if (err?.status !== 409 || err?.error?.code !== 'ORDER_IDEMPOTENCY_STALE') throw err;
        // La clave apuntaba a una orden cancelada/reembolsada: nueva intención.
        return this.enviarOrden(payload, rotarClaveOrden(firma));
      });

      if (orden) {
        this._ordenes.update(lista => [orden, ...lista]);
        return orden;
      }
      return null;
    } catch (e: any) {
      this._error.set(e.message || 'Error al crear la orden');
      console.error('Error al crear orden', e);
      return null;
    } finally {
      this._cargando.set(false);
    }
  }

  /** Alta de orden con la clave de idempotencia en el header (no en el body). */
  private enviarOrden(payload: ICrearOrdenPayload & { userId?: number }, idempotencyKey: string): Promise<Orden> {
    return firstValueFrom(
      this.odooHttp.post<Orden>('/orders', payload, {
        headers: { 'x-idempotency-key': idempotencyKey },
      }),
    );
  }

  async cargarOrdenes(): Promise<void> {
    this._cargando.set(true);
    this._error.set(null);
    try {
      const resp = await firstValueFrom(this.odooHttp.get<{ data: Orden[]; total: number; page: number; limit: number }>('/orders'));
      if (resp?.data) {
        this._ordenes.set(Array.isArray(resp.data) ? resp.data : []);
      }
    } catch (e: any) {
      this._error.set(e.message || this.t.translate('order.errorLoading'));
      console.error('Error al cargar órdenes', e);
    } finally {
      this._cargando.set(false);
    }
  }

  async obtenerOrden(id: number): Promise<Orden | null> {
    try {
      return await firstValueFrom(this.odooHttp.get<Orden>(`/orders/${id}`)) ?? null;
    } catch (e) {
      console.error(`Error al obtener orden ${id}`, e);
      return null;
    }
  }

  async cancelarOrden(id: number): Promise<void> {
    await firstValueFrom(this.odooHttp.post(`/orders/${id}/cancel`, {}));
  }

  async obtenerPuntosRecogida(): Promise<IPuntoRecogida[]> {
    try {
      return await firstValueFrom(this.odooHttp.get<IPuntoRecogida[]>('/pickup-locations')) ?? [];
    } catch (e) {
      console.error('Error al cargar puntos de recogida', e);
      return [];
    }
  }

  /** Papeles adjuntos a la orden (lista de empaque, manifiesto, comprobante…). */
  async listarDocumentos(id: number): Promise<IOrdenDocumento[]> {
    try {
      return await firstValueFrom(this.odooHttp.get<IOrdenDocumento[]>(`/orders/${id}/documents`)) ?? [];
    } catch (e) {
      console.error(`Error al cargar documentos de la orden ${id}`, e);
      return [];
    }
  }

  /** URL de descarga directa (la auth viaja en la cookie de sesión). */
  urlDescargaDocumento(ordenId: number, documentoId: string): string {
    return `${environment.apiUrl}/orders/${ordenId}/documents/${documentoId}/download`;
  }

  async descargarPdf(id: number): Promise<void> {
    try {
      const html = await firstValueFrom(this.odooHttp.getText(`/orders/${id}/pdf`));
      if (html) {
        const blob = new Blob([html], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const ventana = window.open(url, '_blank');
        if (!ventana) {
          const a = document.createElement('a');
          a.href = url;
          a.download = `orden-${id}.html`;
          a.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (e) {
      console.error(`Error al descargar PDF de orden ${id}`, e);
    }
  }
}
