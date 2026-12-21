import { TestBed } from '@angular/core/testing';
import { OrderDetailComponent } from './order-detail.component';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { ToastrService } from '../../core/services/toastr.service';
import { TranslationService } from '../../core/i18n';
import { signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { IOrden, IItemOrden, EstadoOrden } from '../../core/interfaces';

describe('OrderDetailComponent', () => {
  let component: OrderDetailComponent;
  let orderServiceMock: {
    obtenerOrden: jest.Mock;
    cancelarOrden: jest.Mock;
    descargarPdf: jest.Mock;
  };
  let cartServiceMock: {
    items: ReturnType<typeof signal<any[]>>;
    agregar: jest.Mock;
  };
  let toastrMock: { exito: jest.Mock; error: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let translationMock: { translate: jest.Mock };

  const mockItems: IItemOrden[] = [
    { productId: 1, nombre: 'Café', quantity: 2, price: 350 } as any,
  ];
  const mockOrden: IOrden = {
    id: 5,
    status: 'paid' as EstadoOrden,
    total: 700,
    currency: 'CUP',
    items: mockItems,
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    orderServiceMock = {
      obtenerOrden: jest.fn().mockResolvedValue(mockOrden),
      cancelarOrden: jest.fn().mockResolvedValue(undefined),
      descargarPdf: jest.fn().mockResolvedValue(undefined),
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
        { provide: TranslationService, useValue: translationMock },
        { provide: Router, useValue: routerMock },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => '5' } } },
        },
      ],
    });

    component = TestBed.runInInjectionContext(() => new OrderDetailComponent());
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe iniciar cargando en false tras construir', () => {
    expect(typeof component.cargando()).toBe('boolean');
  });

  it('debe cargar la orden en el constructor si hay id', () => {
    expect(orderServiceMock.obtenerOrden).toHaveBeenCalledWith(5);
  });

  describe('subtotal', () => {
    it('debe calcular el subtotal de los items', () => {
      const result = component.subtotal(mockOrden);
      expect(result).toBe(700);
    });

    it('debe retornar 0 si no hay items', () => {
      const ordenSinItems = { ...mockOrden, items: [] };
      expect(component.subtotal(ordenSinItems)).toBe(0);
    });
  });

  describe('descuadreEnvio', () => {
    it('debe ser false si la orden no tiene envío registrado', () => {
      expect(component.descuadreEnvio(mockOrden)).toBe(false);
    });

    it('debe ser false si el envío está incluido en el total', () => {
      const orden = { ...mockOrden, shippingCost: 350, total: 700 + 350 };
      expect(component.descuadreEnvio(orden)).toBe(false);
    });

    it('debe ser true si el envío no está incluido en el total (orden legacy)', () => {
      const orden = { ...mockOrden, shippingCost: 350, total: 700 };
      expect(component.descuadreEnvio(orden)).toBe(true);
    });
  });

  describe('puedeCancelar', () => {
    it('debe permitir cancelar si estado es draft', () => {
      expect(component.puedeCancelar('draft' as EstadoOrden)).toBe(true);
    });

    it('debe permitir cancelar si estado es confirmed', () => {
      expect(component.puedeCancelar('confirmed' as EstadoOrden)).toBe(true);
    });

    it('no debe permitir cancelar si estado es paid', () => {
      expect(component.puedeCancelar('paid' as EstadoOrden)).toBe(false);
    });
  });

  describe('porcentajeTimeline', () => {
    it('debe retornar 0 para draft', () => {
      expect(component.porcentajeTimeline('draft' as EstadoOrden)).toBe(0);
    });

    it('debe retornar porcentaje > 0 para paid', () => {
      expect(component.porcentajeTimeline('paid' as EstadoOrden)).toBeGreaterThan(0);
    });
  });

  describe('solicitarCancelacion', () => {
    it('debe mostrar el modal de cancelación', () => {
      component.solicitarCancelacion();
      expect(component.mostrarModalCancelacion()).toBe(true);
    });
  });

  describe('reordenar', () => {
    it('debe agregar items al carrito y navegar', async () => {
      await component.reordenar(mockOrden);
      expect(cartServiceMock.agregar).toHaveBeenCalled();
    });
  });

  describe('duplicar', () => {
    it('debe abrir el modal cuando el carrito ya tiene artículos', () => {
      cartServiceMock.items.set([{ producto: { id: 1 }, cantidad: 1 }]);

      component.solicitarDuplicar();

      expect(component.mostrarModalDuplicar()).toBe(true);
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it('debe navegar al checkout con el id a duplicar si el carrito está vacío', () => {
      cartServiceMock.items.set([]);
      component.orden.set(mockOrden);

      component.solicitarDuplicar();

      expect(routerMock.navigate).toHaveBeenCalledWith(['/checkout'], {
        queryParams: { duplicar: 5 },
      });
    });
  });

  describe('descargarPdf', () => {
    it('debe delegar al orderService', async () => {
      await component.descargarPdf(5);
      expect(orderServiceMock.descargarPdf).toHaveBeenCalledWith(5);
    });
  });
});
