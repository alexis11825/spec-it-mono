import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AccountComponent } from './account.component';
import { AuthService } from '../../core/services/auth.service';
import { OrderService } from '../../core/services/order.service';
import { CartService } from '../../core/services/cart.service';
import { SeoService } from '../../core/services/seo.service';
import { TranslationService } from '../../core/i18n';
import { IUsuario, IOrden } from '../../core/interfaces';

describe('AccountComponent', () => {
  let component: AccountComponent;

  const mockUsuario: IUsuario = {
    id: 1,
    email: 'test@correo.com',
    nombre: 'Alexis',
    rol: 'usuario',
  };

  const mockOrdenes: IOrden[] = [
    { id: 1, status: 'paid', total: 500, createdAt: '2026-01-15', items: [] } as IOrden,
    { id: 2, status: 'draft', total: 300, createdAt: '2026-02-20', items: [] } as IOrden,
    { id: 3, status: 'confirmed', total: 200, createdAt: '2026-03-10', items: [] } as IOrden,
  ];

  const authServiceMock = {
    usuario: signal<IUsuario | null>(mockUsuario),
    autenticado: signal(true),
    cerrarSesion: jest.fn(),
  };

  const orderServiceMock = {
    ordenes: signal<IOrden[]>(mockOrdenes),
    cargarOrdenes: jest.fn(),
  };

  const cartServiceMock = {
    wishlist: signal([]),
    moverAlCarrito: jest.fn(),
    eliminarDeWishlist: jest.fn(),
  };

  const seoServiceMock = { set: jest.fn() };

  const translationServiceMock = {
    translate: jest.fn((key: string) => key),
    locale: signal('es-CU'),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AccountComponent,
        { provide: AuthService, useValue: authServiceMock },
        { provide: OrderService, useValue: orderServiceMock },
        { provide: CartService, useValue: cartServiceMock },
        { provide: SeoService, useValue: seoServiceMock },
        { provide: TranslationService, useValue: translationServiceMock },
      ],
    });

    component = TestBed.inject(AccountComponent);
    component.metodosPago.set([]);
    component.direccionesGuardadas.set([]);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe inyectar authService', () => {
    expect(component.authService).toBeDefined();
  });

  it('debe inyectar orderService', () => {
    expect(component.orderService).toBeDefined();
  });

  it('debe inyectar cartService', () => {
    expect(component.cartService).toBeDefined();
  });

  it('debe llamar seoService.set en el constructor', () => {
    expect(seoServiceMock.set).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Mi Cuenta' }),
    );
  });

  describe('computed signals', () => {
    it('totalOrdenes debe contar las órdenes', () => {
      expect(component.totalOrdenes()).toBe(3);
    });

    it('ordenesPendientes debe contar draft y confirmed', () => {
      expect(component.ordenesPendientes()).toBe(2);
    });

    it('ordenesCompletadas debe contar paid', () => {
      expect(component.ordenesCompletadas()).toBe(1);
    });

    it('gastoMaximo debe ser al menos 1', () => {
      expect(component.gastoMaximo()).toBeGreaterThanOrEqual(1);
    });
  });

  describe('iconoMetodoPago', () => {
    it('debe devolver emoji para enzona_wallet', () => {
      expect(component.iconoMetodoPago('enzona_wallet')).toBe('👛');
    });

    it('debe devolver emoji para enzona_transfer', () => {
      expect(component.iconoMetodoPago('enzona_transfer')).toBe('🏦');
    });

    it('debe devolver emoji para enzona_qr', () => {
      expect(component.iconoMetodoPago('enzona_qr')).toBe('📱');
    });

    it('debe devolver emoji por defecto para tipo desconocido', () => {
      expect(component.iconoMetodoPago('desconocido')).toBe('💳');
    });
  });

  describe('gestión de métodos de pago', () => {
    it('agregarMetodoPago debe mostrar formulario y resetear campos', () => {
      component.agregarMetodoPago();
      expect(component.mostrarFormMetodoPago()).toBe(true);
      expect(component.nuevoMetodoTipo).toBe('enzona_wallet');
      expect(component.nuevoMetodoAlias).toBe('');
    });

    it('guardarMetodoPago no debe guardar si alias está vacío', () => {
      component.nuevoMetodoAlias = '   ';
      component.guardarMetodoPago();
      expect(component.metodosPago().length).toBe(0);
    });

    it('guardarMetodoPago debe agregar método con alias', () => {
      component.nuevoMetodoTipo = 'enzona_wallet';
      component.nuevoMetodoAlias = 'Mi billetera';
      component.guardarMetodoPago();
      const metodos = component.metodosPago();
      expect(metodos.length).toBe(1);
      expect(metodos[0].label).toBe('Mi billetera');
      expect(metodos[0].tipo).toBe('enzona_wallet');
      expect(metodos[0].predeterminado).toBe(true);
    });

    it('guardarMetodoPago debe usar label por defecto si alias está vacío', () => {
      component.nuevoMetodoTipo = 'enzona_transfer';
      component.nuevoMetodoAlias = '  Transfer  ';
      component.guardarMetodoPago();
      expect(component.metodosPago()[0].label).toBe('Transfer');
    });

    it('segundo método agregado no debe ser predeterminado', () => {
      component.nuevoMetodoAlias = 'Primero';
      component.guardarMetodoPago();
      component.nuevoMetodoAlias = 'Segundo';
      component.guardarMetodoPago();
      expect(component.metodosPago()[0].predeterminado).toBe(true);
      expect(component.metodosPago()[1].predeterminado).toBe(false);
    });

    it('eliminarMetodoPago debe remover el método', () => {
      component.nuevoMetodoAlias = 'Borrar';
      component.guardarMetodoPago();
      const id = component.metodosPago()[0].id;
      component.eliminarMetodoPago(id);
      expect(component.metodosPago().length).toBe(0);
    });

    it('eliminarMetodoPago debe reasignar predeterminado', () => {
      component.nuevoMetodoAlias = 'A';
      component.guardarMetodoPago();
      component.nuevoMetodoAlias = 'B';
      component.guardarMetodoPago();
      const idA = component.metodosPago()[0].id;
      component.eliminarMetodoPago(idA);
      expect(component.metodosPago().length).toBe(1);
      expect(component.metodosPago()[0].predeterminado).toBe(true);
    });

    it('hacerPredeterminado debe marcar solo el indicado', () => {
      component.nuevoMetodoAlias = 'A';
      component.guardarMetodoPago();
      component.nuevoMetodoAlias = 'B';
      component.guardarMetodoPago();
      const idB = component.metodosPago()[1].id;
      component.hacerPredeterminado(idB);
      expect(component.metodosPago()[0].predeterminado).toBe(false);
      expect(component.metodosPago()[1].predeterminado).toBe(true);
    });
  });

  describe('eliminarDireccion', () => {
    it('debe eliminar dirección de la lista', () => {
      component.direccionesGuardadas.set([
        { alias: 'Casa', direccion: { nombreDestinatario: 'Test', calle: 'Calle 1', numero: '', municipio: 'Habana', provincia: 'La Habana' } as any },
        { alias: 'Trabajo', direccion: { nombreDestinatario: 'Test2', calle: 'Calle 2', numero: '', municipio: 'Habana', provincia: 'La Habana' } as any },
      ]);
      component.eliminarDireccion('Casa');
      expect(component.direccionesGuardadas().length).toBe(1);
      expect(component.direccionesGuardadas()[0].alias).toBe('Trabajo');
    });
  });
});
