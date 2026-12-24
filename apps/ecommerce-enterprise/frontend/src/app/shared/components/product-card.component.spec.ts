import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductCardComponent } from './product-card.component';
import { IProducto, EtiquetaProducto } from '../../core/interfaces';
import { TranslationService } from '../../core/i18n';

describe('ProductCardComponent', () => {
  let component: ProductCardComponent;
  let fixture: ComponentFixture<ProductCardComponent>;

  const productoBase: IProducto = {
    id: 1,
    nombre: 'Producto Test',
    descripcion: 'Descripción del producto',
    precio: 100,
    stock: 10,
    imagen: 'https://example.com/img.jpg',
  };

  const mockTranslationService = {
    translate: jest.fn((key: string, params?: Record<string, string | number>) => {
      if (params) {
        let value = key;
        for (const [k, v] of Object.entries(params)) {
          value = value.replace(`{{${k}}}`, String(v));
        }
        return value;
      }
      return key;
    }),
  };

  beforeEach(async () => {
    mockTranslationService.translate.mockClear();

    await TestBed.configureTestingModule({
      imports: [ProductCardComponent],
      providers: [
        { provide: TranslationService, useValue: mockTranslationService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductCardComponent);
    component = fixture.componentInstance;
  });

  /** El botón CTA es el último de la tarjeta; el primero es el de lista de deseos. */
  const botonAgregarAlCarrito = (): HTMLButtonElement => {
    const botones = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    return botones[botones.length - 1] as HTMLButtonElement;
  };

  it('debe crearse', () => {
    fixture.componentRef.setInput('producto', productoBase);
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe mostrar el nombre del producto', () => {
    fixture.componentRef.setInput('producto', productoBase);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Producto Test');
  });

  it('debe emitir agregarCarrito al hacer click', () => {
    fixture.componentRef.setInput('producto', productoBase);
    fixture.detectChanges();
    jest.spyOn(component.agregarCarrito, 'emit');
    botonAgregarAlCarrito().click();
    expect(component.agregarCarrito.emit).toHaveBeenCalledWith(productoBase);
  });

  it('debe emitir abrirVista al hacer click en la tarjeta', () => {
    fixture.componentRef.setInput('producto', productoBase);
    fixture.detectChanges();
    jest.spyOn(component.abrirVista, 'emit');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="button"]')!.click();
    expect(component.abrirVista.emit).toHaveBeenCalledWith(productoBase);
  });

  it('no debe emitir abrirVista al agregar al carrito', () => {
    fixture.componentRef.setInput('producto', productoBase);
    fixture.detectChanges();
    jest.spyOn(component.abrirVista, 'emit');
    botonAgregarAlCarrito().click();
    expect(component.abrirVista.emit).not.toHaveBeenCalled();
  });

  it('debe deshabilitar botón cuando stock es 0', () => {
    const sinStock = { ...productoBase, stock: 0 };
    fixture.componentRef.setInput('producto', sinStock);
    fixture.detectChanges();
    expect(botonAgregarAlCarrito().disabled).toBe(true);
  });

  it('debe mostrar badge de etiqueta cuando existe', () => {
    const conEtiqueta = { ...productoBase, etiqueta: 'oferta' as EtiquetaProducto };
    fixture.componentRef.setInput('producto', conEtiqueta);
    fixture.detectChanges();
    const badge = (fixture.nativeElement as HTMLElement).querySelector('span.absolute');
    expect(badge).toBeTruthy();
  });

  describe('stockDisponible', () => {
    it('debe usar stockDisponible si está definido', () => {
      const p = { ...productoBase, stockDisponible: 5, stock: 10 };
      fixture.componentRef.setInput('producto', p);
      fixture.detectChanges();
      expect(component.stockDisponible()).toBe(5);
    });

    it('debe usar stock si stockDisponible no está definido', () => {
      fixture.componentRef.setInput('producto', productoBase);
      fixture.detectChanges();
      expect(component.stockDisponible()).toBe(10);
    });
  });

  describe('textoEtiqueta', () => {
    it('debe retornar texto para etiqueta oferta', () => {
      expect(component.textoEtiqueta('oferta')).toBe('shared.productCard.offer');
      expect(mockTranslationService.translate).toHaveBeenCalledWith('shared.productCard.offer');
    });

    it('debe retornar texto para etiqueta nuevo', () => {
      expect(component.textoEtiqueta('nuevo')).toBe('shared.productCard.new');
      expect(mockTranslationService.translate).toHaveBeenCalledWith('shared.productCard.new');
    });

    it('debe retornar texto para etiqueta popular', () => {
      expect(component.textoEtiqueta('popular')).toBe('shared.productCard.popular');
      expect(mockTranslationService.translate).toHaveBeenCalledWith('shared.productCard.popular');
    });
  });

  describe('claseEtiqueta', () => {
    it('debe retornar clase roja para oferta', () => {
      expect(component.claseEtiqueta('oferta')).toContain('bg-red-500');
    });

    it('debe retornar clase verde para nuevo', () => {
      expect(component.claseEtiqueta('nuevo')).toContain('bg-emerald-500');
    });

    it('debe retornar clase azul para popular', () => {
      expect(component.claseEtiqueta('popular')).toContain('bg-blue-500');
    });
  });
});
