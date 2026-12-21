import { Injectable, signal, computed, NgZone, inject } from '@angular/core';
import { forkJoin } from 'rxjs';
import { OdooHttpService } from './odoo-http.service';
import { AuthService } from './auth.service';
import { IProducto, IResenaProducto, IFiltrosCatalogo, EtiquetaProducto } from '../interfaces';

export type Producto = IProducto & { stockDisponible?: number };
type Resena = IResenaProducto;

const DIAS_COMO_NUEVO = 30;
const CALIFICACION_POPULAR = 4;
const STOCK_OFERTA_MAX = 5;

/**
 * Servicio de productos basado en Signals.
 * Gestiona el catálogo obtenido del backend (product‑service / Odoo).
 */
@Injectable({ providedIn: 'root' })
export class ProductService {
  // Señales de estado
  private readonly _productos = signal<Producto[]>([]);
  private readonly _cargando = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _filtroCategoria = signal<string | null>(null);
  private readonly _busqueda = signal('');
  private readonly _precioMin = signal<number | null>(null);
  private readonly _precioMax = signal<number | null>(null);
  private readonly _soloDisponibles = signal(false);
  private readonly _pagina = signal(1);
  private readonly _porPagina = signal(12);
  private readonly _productoSeleccionado = signal<Producto | null>(null);

  // Señales computadas (solo lectura)
  readonly productos = this._productos.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly error = this._error.asReadonly();
  readonly productoSeleccionado = this._productoSeleccionado.asReadonly();

  // Categorías obtenidas del backend
  private readonly _categorias = signal<string[]>([]);
  readonly categorias = this._categorias.asReadonly();

  // Producto para vista rápida
  private readonly _productoVistaRapida = signal<Producto | null>(null);
  readonly productoVistaRapida = this._productoVistaRapida.asReadonly();

  // Productos filtrados por categoría, búsqueda, precio y disponibilidad
  readonly productosFiltrados = computed(() => {
    let lista = this._productos();
    const categoria = this._filtroCategoria();
    const busqueda = this._busqueda().toLowerCase();
    const precioMin = this._precioMin();
    const precioMax = this._precioMax();
    const soloDisponibles = this._soloDisponibles();

    if (categoria) {
      lista = lista.filter(p => p.categoria === categoria);
    }
    if (busqueda) {
      lista = lista.filter(p =>
        p.nombre.toLowerCase().includes(busqueda) ||
        p.descripcion.toLowerCase().includes(busqueda)
      );
    }
    if (precioMin !== null) {
      lista = lista.filter(p => p.precio >= precioMin!);
    }
    if (precioMax !== null) {
      lista = lista.filter(p => p.precio <= precioMax!);
    }
    if (soloDisponibles) {
      lista = lista.filter(p => (p.stockDisponible ?? p.stock) > 0);
    }
    return lista;
  });

  // Total de productos (sin paginación)
  readonly totalProductos = computed(() => this.productosFiltrados().length);

  // Total de productos sin filtros
  readonly totalProductosSinFiltros = computed(() => this._productos().length);

  // Rango de precios del catálogo
  readonly rangoPrecios = computed(() => {
    const lista = this._productos();
    if (lista.length === 0) return { min: 0, max: 0 };
    const precios = lista.map(p => p.precio);
    return { min: Math.floor(Math.min(...precios)), max: Math.ceil(Math.max(...precios)) };
  });

  // Productos paginados
  readonly productosPaginados = computed(() => {
    const lista = this.productosFiltrados();
    const pagina = this._pagina();
    const porPagina = this._porPagina();
    const inicio = (pagina - 1) * porPagina;
    return lista.slice(inicio, inicio + porPagina);
  });

  // Total de páginas
  readonly totalPaginas = computed(() => {
    const total = this.totalProductos();
    const porPagina = this._porPagina();
    return Math.max(1, Math.ceil(total / porPagina));
  });

  // Página actual
  readonly paginaActual = this._pagina.asReadonly();

  private readonly odooHttp = inject(OdooHttpService);
  private readonly authService = inject(AuthService);
  private readonly ngZone = inject(NgZone);

  /** Inferir etiqueta según reglas de negocio si el producto no la tiene */
  private inferirEtiqueta(producto: Producto): EtiquetaProducto | undefined {
    if (producto.etiqueta) return producto.etiqueta;

    const stock = producto.stockDisponible ?? producto.stock;

    // 🆕 Nuevo: creado en los últimos N días
    if (producto.createdAt) {
      const dias = (Date.now() - new Date(producto.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      if (dias <= DIAS_COMO_NUEVO) return 'nuevo';
    }

    // 👍 Popular: alta calificación
    if (producto.calificacion && producto.calificacion >= CALIFICACION_POPULAR) return 'popular';

    // 🔥 Oferta: pocas unidades disponibles (urgencia)
    if (stock > 0 && stock <= STOCK_OFERTA_MAX) return 'oferta';

    return undefined;
  }

  /** Obtener todos los productos del backend */
  cargarProductos(): void {
    this._cargando.set(true);
    this._error.set(null);

    this.cargarCategorias();

    forkJoin({
      productosBase: this.odooHttp.get<Producto[]>('/products'),
      stockData: this.odooHttp.get<{ id: number; stockDisponible: number }[]>('/products/with-stock'),
    }).subscribe({
      next: ({ productosBase, stockData }) => {
        const stockMap = new Map<number, number>();
        (stockData ?? []).forEach(s => stockMap.set(s.id, s.stockDisponible ?? 0));
        const merged: Producto[] = (productosBase ?? []).map(p => {
          const withStock = { ...p, stockDisponible: stockMap.get(p.id) ?? 0 };
          return { ...withStock, etiqueta: this.inferirEtiqueta(withStock) };
        });
        this._productos.set(merged);
        this._cargando.set(false);
      },
      error: (e: unknown) => {
        const message = e instanceof Error ? e.message : 'Error al cargar los productos';
        this._error.set(message);
        console.error('Error al cargar productos', e);
        this._cargando.set(false);
      },
    });
  }

  /** Obtener un producto por ID y establecerlo como seleccionado */
  obtenerProducto(id: number): void {
    this._productoSeleccionado.set(null);
    this._cargando.set(true);
    this.odooHttp.get<Producto>(`/products/${id}`).subscribe({
      next: (producto) => {
        if (producto) {
          this._productoSeleccionado.set(producto);
        }
        this._cargando.set(false);
      },
      error: (e) => {
        console.error(`Error al obtener producto ${id}`, e);
        this._cargando.set(false);
      },
    });
  }

  /** Filtrar por categoría */
  filtrarCategoria(categoria: string | null): void {
    this._filtroCategoria.set(categoria);
    this._pagina.set(1);
  }

  /** Buscar productos */
  buscar(termino: string): void {
    this._busqueda.set(termino);
    this._pagina.set(1);
  }

  /** Filtrar por rango de precio */
  filtrarPrecio(min: number | null, max: number | null): void {
    this._precioMin.set(min);
    this._precioMax.set(max);
    this._pagina.set(1);
  }

  /** Filtrar solo disponibles */
  filtrarDisponibilidad(soloDisponibles: boolean): void {
    this._soloDisponibles.set(soloDisponibles);
    this._pagina.set(1);
  }

  /** Cambiar página */
  cambiarPagina(pagina: number): void {
    const total = this.totalPaginas();
    if (pagina >= 1 && pagina <= total) {
      this._pagina.set(pagina);
    }
  }

  /** Cambiar items por página */
  cambiarPorPagina(porPagina: number): void {
    this._porPagina.set(porPagina);
    this._pagina.set(1);
  }

  /** Abrir vista rápida */
  abrirVistaRapida(producto: Producto): void {
    this._productoVistaRapida.set(producto);
  }

  /** Cerrar vista rápida */
  cerrarVistaRapida(): void {
    this._productoVistaRapida.set(null);
  }

  /** Obtener categorías del backend */
  cargarCategorias(): void {
    this.odooHttp.get<string[]>('/products/categories').subscribe({
      next: (cats) => {
        if (cats) {
          this._categorias.set(cats);
        }
      },
      error: (e) => {
        console.error('Error al cargar categorías', e);
      },
    });
  }

  /** Obtener filtros actuales como objeto */
  obtenerFiltros(): IFiltrosCatalogo {
    return {
      categoria: this._filtroCategoria() ?? undefined,
      busqueda: this._busqueda() || undefined,
      precioMin: this._precioMin() ?? undefined,
      precioMax: this._precioMax() ?? undefined,
      ordenar: undefined,
      pagina: this._pagina(),
      porPagina: this._porPagina(),
    };
  }
}
