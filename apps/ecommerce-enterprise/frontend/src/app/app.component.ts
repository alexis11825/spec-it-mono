import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NavbarComponent } from './shared/components/navbar.component';
import { FooterComponent } from './shared/components/footer.component';
import { ToastrComponent } from './shared/components/toastr/toastr.component';
import { LoadingService } from './core/services/loading.service';

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterOutlet, NavbarComponent, FooterComponent, ToastrComponent],
  template: `
    <app-navbar />
    @if (loadingService.cargando()) {
      <div class="fixed top-0 left-0 w-full h-1 z-50 bg-blue-600 animate-pulse"></div>
    }
    <main class="min-h-[calc(100vh-120px)] p-4 mx-auto" [ngClass]="isAdmin() ? 'max-w-[1600px]' : 'max-w-6xl'">
      <router-outlet />
    </main>
    <app-footer />
    <app-toastr />
  `,
})
export class AppComponent {
  readonly loadingService = inject(LoadingService);
  private readonly router = inject(Router);
  readonly isAdmin = signal(this.router.url.startsWith('/admin'));

  constructor() {
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.isAdmin.set(this.router.url.startsWith('/admin')));
  }
}
