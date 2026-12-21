import { Injectable, signal, computed, effect, inject } from '@angular/core';
import { IProducto, IItemCarrito } from '../interfaces';
import { ExchangeRateService, CurrencyCode } from './exchange-rate.service';
import { OdooHttpService } from './odoo-http.service';
import { AnalyticsService } from './analytics.service';
import { ShippingService, CotizacionEnvio } from './shipping.service';
import { AuthService } from './auth.service';
import { TranslationService } from '../i18n';
import { firstValueFrom } from 'rxjs';

type Producto = IProducto;
type ItemCarrito = IItemCarrito;

export interface ICupon {
  codigo: string;
  descuento: number; // porcentaje 0-100
  descripcion?: string;
  freeShipping?: boolean;
  minOrderAmount?: number;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly exchangeRate = inject(ExchangeRateService);
  private readonly odooHttp = inject(OdooHttpService);
  private readonly auth = inject(AuthService);
  private readonly t = inject(TranslationService);
  private readonly analytics = inject(AnalyticsService);
  private readonly shipping = inject(ShippingService);
  private readonly _items = signal<ItemCarrito[]>(this.restaurarCarrito());
  private readonly _procesando = signal(false);
  private readonly _monedaSeleccionada = signal<CurrencyCode>('CUP');
  private readonly _cuponAplicado = signal<ICupon | null>(this.restaurarCupon());
  private readonly _wishlist = signal<ItemCarrito[]>(this.restaurarWishlist());
  private readonly _errorCupon = signal<string | null>(null);

  /** Última cotización recibida del backend para `_provinciaCotizada`. */
  private readonly _cotizacion = signal<CotizacionEnvio | null>(null);
  /** Clave `provincia|municipio` de la última cotización (para invalidar al cambiar de destino). */
  private readonly _provinciaCotizada = signal<string>('');
  /** Contador para descartar respuestas que llegan después de cambiar de provincia o subtotal. */
  private _solicitudesCotizacion = 0;
  /** La recogida en punto no cobra envío (checkout pone false y true al volver a domicilio). */
  private readonly _cobraEnvio = signal(true);

  readonly items = this._items.asReadonly();
  readonly procesando = this._procesando.asReadonly();
  readonly monedaSeleccionada = this._monedaSeleccionada.asReadonly();
  readonly cuponAplicado = this._cuponAplicado.asReadonly();
  readonly wishlist = this._wishlist.asReadonly();
  readonly errorCupon = this._errorCupon.asReadonly();
  readonly cotizacion = this._cotizacion.asReadonly();

  readonly total = computed(() =>
    this._items().reduce((acc, item) => acc + item.producto.precio * item.cantidad, 0)
  );

  readonly ahorro = computed(() => {
    const cupon = this._cuponAplicado();
    if (!cupon) return 0;
    return this.total() * (cupon.descuento / 100);
  });

  readonly totalConDescuento = computed(() => this.total() - this.ahorro());

  readonly totalEnMoneda = computed(() => {
    const moneda = this._monedaSeleccionada();
    const totalCUP = this.totalConDescuento();
    return this.exchangeRate.convertirSync(totalCUP, 'CUP', moneda);
  });

  readonly ahorroEnMoneda = computed(() => {
    const moneda = this._monedaSeleccionada();
    return this.exchangeRate.convertirSync(this.ahorro(), 'CUP', moneda);
  });

  /** Zona que calculó el envío (null si ninguna cubre la provincia o no hay cotización). */
  readonly zonaEnvio = computed(() => this._cotizacion()?.zona ?? null);

  /** Métodos de envío habilitados en la zona (domicilio, punto de recogida...). */
  readonly metodosEnvio = computed(() => this._cotizacion()?.metodosEnvio ?? []);

  readonly costoEnvio = computed(() => {
    if (!this._cobraEnvio()) return 0;
    const cupon = this._cuponAplicado();
    if (cupon?.freeShipping || cupon?.codigo === 'ENVIOGRATIS') return 0;
    const cotizacion = this._cotizacion();
    // Sólo vale la cotización si una zona cubre la provincia: sin zona la API
    // responde `zona: null` con costo 0, y usar ese 0 regalaba el envío.
    if (cotizacion?.zona) return cotizacion.costo;
    // Sin zona ni cotización: el backend ya responde con `costo: 0`, por lo que
    // el envío queda en 0 (gratis) de forma consistente con la política de zonas.
    return 0;
  });

  readonly costoEnvioEnMoneda = computed(() => {
    const moneda = this._monedaSeleccionada();
    return this.exchangeRate.convertirSync(this.costoEnvio(), 'CUP', moneda);
  });

  readonly totalFinal = computed(() => this.totalConDescuento() + this.costoEnvio());

  readonly totalFinalEnMoneda = computed(() => {
    const moneda = this._monedaSeleccionada();
    return this.exchangeRate.convertirSync(this.totalFinal(), 'CUP', moneda);
  });

  readonly cantidadTotal = computed(() =>
    this._items().reduce((acc, item) => acc + item.cantidad, 0)
  );

  readonly vacio = computed(() => this._items().length === 0);

  constructor() {
    effect(() => {
      const items = this._items();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('carrito', JSON.stringify(items));
      }
    });

    effect(() => {
      const cupon = this._cuponAplicado();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('cupon', cupon ? JSON.stringify(cupon) : '');
      }
    });

    effect(() => {
      const wl = this._wishlist();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('wishlist', JSON.stringify(wl));
      }
    });

    this.exchangeRate.cargarTasas();
  }

  cambiarMoneda(moneda: CurrencyCode): void {
    this._monedaSeleccionada.set(moneda);
  }

  precioEnMoneda(precioCUP: number): number {
    return this.exchangeRate.convertirSync(precioCUP, 'CUP', this._monedaSeleccionada());
  }

  stockBajo(producto: Producto): boolean {
    return producto.stock > 0 && producto.stock <= 3;
  }

  // ─── Envío ───────────────────────────────────────────────

  /** Activa o desactiva el cobro de envío (recogida en punto = no cobrar). */
  setCobrarEnvio(cobrar: boolean): void {
    this._cobraEnvio.set(cobrar);
  }

  /**
   * Cotiza el envío en el gateway según provincia, subtotal y municipio (M6).
   *
   * El `municipio` puede ser un pueblo con tarifa propia (localidad): si
   * coincide, el gateway aplica la tarifa del pueblo en lugar de la provincial.
   *
   * Cambiar de provincia o pueblo invalida la cotización anterior de
   * inmediato, para no mostrar el precio de otro destino mientras llega la
   * respuesta; si el backend falla, se conserva `null` y `costoEnvio` cae a
   * la regla local.
   */
  async cotizarEnvio(provincia: string, subtotalCUP?: number, municipio?: string): Promise<void> {
    const limpia = provincia.trim();
    const municipioLimpio = (municipio ?? '').trim();
    const clave = `${limpia}|${municipioLimpio}`;
    const solicitud = ++this._solicitudesCotizacion;

    if (!limpia) {
      this._provinciaCotizada.set('');
      this._cotizacion.set(null);
      return;
    }

    if (this._provinciaCotizada() !== clave) {
      this._provinciaCotizada.set(clave);
      this._cotizacion.set(null);
    }

    const subtotal = subtotalCUP ?? this.totalConDescuento();
    const cotizacion = await this.shipping.cotizar(limpia, subtotal, 0, municipioLimpio || undefined);

    // Otra cotización se lanzó después de esta: su respuesta ya no aplica.
    if (solicitud !== this._solicitudesCotizacion) return;
    if (cotizacion) this._cotizacion.set(cotizacion);
  }

  // ─── Cupón ───────────────────────────────────────────────

  async aplicarCupon(codigo: string): Promise<void> {
    const normalizado = codigo.trim().toUpperCase();
    this._errorCupon.set(null);

    try {
      const userId = this.auth.usuario()?.id;
      let url = `/coupons/validate?code=${encodeURIComponent(normalizado)}&orderAmount=${this.total()}`;
      if (userId) url += `&userId=${userId}`;
      const resp = await firstValueFrom(
        this.odooHttp.get<{ id: number; code: string; discountPercent: number; description: string | null; freeShipping: boolean; minOrderAmount: number; perUserLimit: number }>(url),
      );
      if (resp) {
        this._cuponAplicado.set({
          codigo: resp.code,
          descuento: resp.discountPercent,
          descripcion: resp.description ?? undefined,
          freeShipping: resp.freeShipping,
          minOrderAmount: resp.minOrderAmount,
        });
        return;
      }
    } catch {
      this._errorCupon.set(this.t.translate('cart.serviceUnavailable'));
      return;
    }

    this._errorCupon.set(this.t.translate('cart.invalidCoupon'));
  }

  removerCupon(): void {
    this._cuponAplicado.set(null);
    this._errorCupon.set(null);
  }

  // ─── Wishlist (Guardar para después) ─────────────────────

  guardarParaDespues(productoId: number): void {
    const items = this._items();
    const item = items.find(i => i.producto.id === productoId);
    if (!item) return;

    const yaEnWishlist = this._wishlist().some(i => i.producto.id === productoId);
    if (!yaEnWishlist) {
      this._wishlist.update(lista => [...lista, { producto: item.producto, cantidad: 1 }]);
    }
    this.eliminar(productoId);
  }

  moverAlCarrito(productoId: number): void {
    const wl = this._wishlist();
    const item = wl.find(i => i.producto.id === productoId);
    if (!item) return;

    this.agregar(item.producto);
    this._wishlist.update(lista => lista.filter(i => i.producto.id !== productoId));
  }

  eliminarDeWishlist(productoId: number): void {
    this._wishlist.update(lista => lista.filter(i => i.producto.id !== productoId));
  }

  enWishlist(productoId: number): boolean {
    return this._wishlist().some(i => i.producto.id === productoId);
  }

  toggleWishlist(producto: Producto): void {
    if (this.enWishlist(producto.id)) {
      this._wishlist.update(lista => lista.filter(i => i.producto.id !== producto.id));
    } else {
      this._wishlist.update(lista => [...lista, { producto, cantidad: 1 }]);
    }
  }

  // ─── Carrito ─────────────────────────────────────────────

  agregar(producto: Producto, cantidad = 1): void {
    const items = this._items();
    const existente = items.find(i => i.producto.id === producto.id);

    if (existente) {
      this._items.update(lista =>
        lista.map(i =>
          i.producto.id === producto.id
            ? { ...i, cantidad: i.cantidad + cantidad }
            : i
        )
      );
    } else {
      this._items.update(lista => [...lista, { producto, cantidad }]);
    }

    // Etapa "carrito" del embudo de conversión (una vez por sesión)
    this.analytics.registrar('cart', { unaPorSesion: true });
  }

  eliminar(productoId: number): void {
    this._items.update(lista => lista.filter(i => i.producto.id !== productoId));
  }

  cambiarCantidad(productoId: number, cantidad: number): void {
    if (cantidad <= 0) {
      this.eliminar(productoId);
      return;
    }
    this._items.update(lista =>
      lista.map(i =>
        i.producto.id === productoId ? { ...i, cantidad } : i
      )
    );
  }

  vaciar(): void {
    this._items.set([]);
  }

  // ─── Persistencia ────────────────────────────────────────

  private restaurarCarrito(): ItemCarrito[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const guardado = localStorage.getItem('carrito');
      return guardado ? JSON.parse(guardado) : [];
    } catch {
      return [];
    }
  }

  private restaurarCupon(): ICupon | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const guardado = localStorage.getItem('cupon');
      return guardado ? JSON.parse(guardado) : null;
    } catch {
      return null;
    }
  }

  private restaurarWishlist(): ItemCarrito[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const guardado = localStorage.getItem('wishlist');
      return guardado ? JSON.parse(guardado) : [];
    } catch {
      return [];
    }
  }
}
