import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AppComponent } from './app.component';
import { LoadingService } from './core/services/loading.service';
import { AuthService } from './core/services/auth.service';
import { CartService } from './core/services/cart.service';
import { TranslationService } from './core/i18n';

describe('AppComponent', () => {
  let component: AppComponent;
  let fixture: ComponentFixture<AppComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        LoadingService,
        { provide: AuthService, useValue: { autenticado: signal(false), cerrarSesion: jest.fn() } },
        { provide: CartService, useValue: { cantidadTotal: signal(0), wishlist: signal<number[]>([]) } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('debe inyectar LoadingService', () => {
    expect(component.loadingService).toBeTruthy();
  });

  it('debe renderizar navbar', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-navbar')).toBeTruthy();
  });

  it('debe renderizar footer', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-footer')).toBeTruthy();
  });

  it('debe renderizar router-outlet', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });

  it('debe renderizar toastr', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-toastr')).toBeTruthy();
  });

  it('debe mostrar barra de carga cuando loadingService.cargando es true', () => {
    const loadingService = TestBed.inject(LoadingService);
    loadingService.mostrar();
    fixture.detectChanges();
    const bar = (fixture.nativeElement as HTMLElement).querySelector('.animate-pulse');
    expect(bar).toBeTruthy();
    loadingService.ocultar();
  });

  it('no debe mostrar barra de carga cuando loadingService.cargando es false', () => {
    fixture.detectChanges();
    const bar = (fixture.nativeElement as HTMLElement).querySelector('.animate-pulse');
    expect(bar).toBeFalsy();
  });
});
