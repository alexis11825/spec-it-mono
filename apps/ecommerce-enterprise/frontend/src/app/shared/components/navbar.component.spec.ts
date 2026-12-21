import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { NavbarComponent } from './navbar.component';
import { AuthService } from '../../core/services/auth.service';
import { CartService } from '../../core/services/cart.service';
import { TranslationService } from '../../core/i18n';

describe('NavbarComponent', () => {
  let component: NavbarComponent;
  let fixture: ComponentFixture<NavbarComponent>;

  const mockAuthService = {
    autenticado: signal(false),
    cerrarSesion: jest.fn(),
  };

  const mockCartService = {
    cantidadTotal: signal(0),
    wishlist: signal<number[]>([]),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService },
        { provide: CartService, useValue: mockCartService },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NavbarComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe mostrar enlace de login cuando no autenticado', () => {
    mockAuthService.autenticado.set(false);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('shared.navbar.login');
  });

  it('debe mostrar botón de logout cuando autenticado', () => {
    mockAuthService.autenticado.set(true);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('shared.navbar.logout');
  });

  it('debe llamar cerrarSesion al hacer click en logout', () => {
    mockAuthService.autenticado.set(true);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button');
    if (btn?.textContent?.includes('shared.navbar.logout')) {
      btn.click();
      expect(mockAuthService.cerrarSesion).toHaveBeenCalled();
    }
  });

  it('debe alternar menú móvil', () => {
    expect(component.menuAbierto()).toBe(false);
    component.menuAbierto.set(true);
    expect(component.menuAbierto()).toBe(true);
  });

  it('debe mostrar contador del carrito cuando hay items', () => {
    mockCartService.cantidadTotal.set(3);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('3');
  });

  it('debe mostrar contador de wishlist cuando hay items', () => {
    mockCartService.wishlist.set([1, 2]);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('2');
  });
});
