import { TestBed } from '@angular/core/testing';
import { OrdersComponent } from './orders.component';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { ToastrService } from '../../core/services/toastr.service';
import { SeoService } from '../../core/services/seo.service';
import { TranslationService } from '../../core/i18n';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { IOrden, EstadoOrden } from '../../core/interfaces';

describe('OrdersComponent', () => {
  let component: OrdersComponent;
  let orderServiceMock: {
    ordenes: ReturnType<typeof signal<IOrden[]>>;
    cargando: ReturnType<typeof signal<boolean>>;
    cargarOrdenes: jest.Mock;
  };
  let cartServiceMock: {
    items: ReturnType<typeof signal<any[]>>;
    agregar: jest.Mock;
  };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let translationMock: { translate: jest.Mock };

  const mockOrden: IOrden = {
    id: 1,
    status: 'paid' as EstadoOrden,
    total: 700,
    currency: 'CUP',
    items: [{ productId: 1, nombre: 'Café', quantity: 2, price: 350 } as any],
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    orderServiceMock = {
      ordenes: signal([mockOrden]),
      cargando: signal(false),
      cargarOrdenes: jest.fn().mockResolvedValue(undefined),
    };
    cartServiceMock = {
      items: signal([]),
      agregar: jest.fn(),
    };
    toastrMock = { exito: jest.fn(), error: jest.fn() };
    routerMock = { navigate: jest.fn() };
    translationMock = { translate: jest.fn(key => key) };

    TestBed.configureTestingModule({
      providers: [
        { provide: OrderService, useValue: orderServiceMock },
        { provide: CartService, useValue: cartServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: SeoService, useValue: { set: jest.fn() } },
        { provide: TranslationService, useValue: translationMock },
        { provide: Router, useValue: routerMock },
      ],
    });

    component = TestBed.runInInjectionContext(() => new OrdersComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe tener filtroActivo en "todas" por defecto', () => {
    expect(component.filtroActivo()).toBe('todas');
  });

  it('debe tener busqueda vacía por defecto', () => {
    expect(component.busqueda()).toBe('');
  });

  describe('contarPorEstado', () => {
    it('debe contar órdenes por estado', () => {
      expect(component.contarPorEstado('paid')).toBe(1);
      expect(component.contarPorEstado('draft')).toBe(0);
    });
  });

  describe('esStepActivoOCompletado', () => {
    it('debe determinar si un step está completado', () => {
      expect(component.esStepActivoOCompletado('paid' as EstadoOrden, 'confirmed')).toBe(true);
    });

    it('debe retornar false para steps futuros', () => {
      expect(component.esStepActivoOCompletado('paid' as EstadoOrden, 'shipped')).toBe(false);
    });
  });

  describe('verDetalle', () => {
    it('debe navegar al detalle de la orden', () => {
      component.verDetalle(1);
      expect(routerMock.navigate).toHaveBeenCalledWith(['/orders', 1]);
    });
  });

  describe('reordenar', () => {
    it('debe agregar items no duplicados al carrito', () => {
      component.reordenar(mockOrden);
      expect(cartServiceMock.agregar).toHaveBeenCalled();
    });

    it('debe mostrar error si todos los items ya están en el carrito', () => {
      cartServiceMock.items = signal([{ producto: { id: 1 }, cantidad: 1 }]);
      component.reordenar(mockOrden);
      expect(toastrMock.error).toHaveBeenCalled();
    });
  });

  describe('ordenesFiltradas', () => {
    it('debe retornar todas las órdenes si filtroActivo es "todas"', () => {
      expect(component.ordenesFiltradas().length).toBe(1);
    });

    it('debe filtrar por estado', () => {
      component.filtroActivo.set('draft');
      expect(component.ordenesFiltradas().length).toBe(0);
    });

    it('debe filtrar por búsqueda', () => {
      component.busqueda.set('1');
      expect(component.ordenesFiltradas().length).toBe(1);
    });

    it('debe retornar vacío si la búsqueda no coincide', () => {
      component.busqueda.set('999');
      expect(component.ordenesFiltradas().length).toBe(0);
    });
  });
});
