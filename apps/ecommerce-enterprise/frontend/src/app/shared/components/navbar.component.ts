import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { CartService } from '../../core/services/cart.service';
import { TransPipe } from '../../core/i18n';

@Component({
  selector: 'app-navbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, TransPipe],
  template: `
    <nav class="flex justify-between items-center px-4 py-3 bg-blue-700 text-white shadow-md relative">
      <div class="flex items-center gap-3">
        <button
          class="md:hidden bg-transparent border-none text-white cursor-pointer p-1"
          (click)="menuAbierto.set(!menuAbierto())"
          [attr.aria-expanded]="menuAbierto()"
          [attr.aria-label]="'shared.navbar.openMenu' | trans"
        >
          @if (menuAbierto()) {
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          } @else {
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          }
        </button>

        <a routerLink="/" class="text-white no-underline text-xl font-bold">🛒 E-Commerce</a>
      </div>

      <!-- Desktop nav links -->
      <div class="hidden md:flex gap-5">
        <a routerLink="/catalog" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: false }"
           class="text-blue-100 no-underline text-sm hover:text-white hover:border-b-2 hover:border-white pb-1">
          {{ 'shared.navbar.catalog' | trans }}
        </a>
        @if (authService.autenticado()) {
          <a routerLink="/orders" routerLinkActive="active"
             class="text-blue-100 no-underline text-sm hover:text-white hover:border-b-2 hover:border-white pb-1">
            {{ 'shared.navbar.myOrders' | trans }}
          </a>
          <a routerLink="/account" routerLinkActive="active"
             class="text-blue-100 no-underline text-sm hover:text-white hover:border-b-2 hover:border-white pb-1">
            {{ 'shared.navbar.myAccount' | trans }}
          </a>
        }
      </div>

      <!-- Desktop action buttons -->
      <div class="hidden md:flex items-center gap-4">
        <a routerLink="/wishlist" class="text-white no-underline relative text-sm">
          ❤️ {{ 'shared.navbar.wishlist' | trans }}
          @if (cartService.wishlist().length > 0) {
            <span class="absolute -top-2 -right-3 bg-red-700 text-white text-xs px-1 rounded-full font-bold">
              {{ cartService.wishlist().length }}
            </span>
          }
        </a>

        <a routerLink="/cart" class="text-white no-underline relative text-sm">
          🛍️ {{ 'shared.navbar.cart' | trans }}
          @if (cartService.cantidadTotal() > 0) {
            <span class="absolute -top-2 -right-3 bg-red-700 text-white text-xs px-1 rounded-full font-bold">
              {{ cartService.cantidadTotal() }}
            </span>
          }
        </a>

        @if (authService.autenticado()) {
          <button (click)="authService.cerrarSesion()"
                  class="bg-transparent border border-white/50 text-white px-3 py-1 rounded cursor-pointer text-sm hover:bg-white/10">
            {{ 'shared.navbar.logout' | trans }}
          </button>
        } @else {
          <a routerLink="/auth"
             class="bg-white/20 text-white px-3 py-1 rounded no-underline text-sm hover:bg-white/30">
            {{ 'shared.navbar.login' | trans }}
          </a>
        }
      </div>

      <!-- Mobile icons (cart + auth) -->
      <div class="flex md:hidden items-center gap-3">
        <a routerLink="/wishlist" class="text-white no-underline relative text-sm">
          ❤️
          @if (cartService.wishlist().length > 0) {
            <span class="absolute -top-2 -right-3 bg-red-700 text-white text-xs px-1 rounded-full font-bold">
              {{ cartService.wishlist().length }}
            </span>
          }
        </a>
        <a routerLink="/cart" class="text-white no-underline relative text-sm">
          🛍️
          @if (cartService.cantidadTotal() > 0) {
            <span class="absolute -top-2 -right-3 bg-red-700 text-white text-xs px-1 rounded-full font-bold">
              {{ cartService.cantidadTotal() }}
            </span>
          }
        </a>
      </div>

      <!-- Mobile dropdown menu -->
      @if (menuAbierto()) {
        <div class="absolute top-full left-0 right-0 bg-blue-800 shadow-lg z-50 md:hidden"
             tabindex="-1"
             (keydown.escape)="menuAbierto.set(false)">
          <div class="flex flex-col p-4 gap-3">
            <a routerLink="/catalog" (click)="menuAbierto.set(false)"
               class="text-blue-100 no-underline text-base hover:text-white py-2 border-b border-blue-600">
              {{ 'shared.navbar.catalog' | trans }}
            </a>
            @if (authService.autenticado()) {
              <a routerLink="/orders" (click)="menuAbierto.set(false)"
                 class="text-blue-100 no-underline text-base hover:text-white py-2 border-b border-blue-600">
                {{ 'shared.navbar.myOrders' | trans }}
              </a>
              <a routerLink="/account" (click)="menuAbierto.set(false)"
                 class="text-blue-100 no-underline text-base hover:text-white py-2 border-b border-blue-600">
                {{ 'shared.navbar.myAccount' | trans }}
              </a>
              <button (click)="authService.cerrarSesion(); menuAbierto.set(false)"
                      class="bg-transparent border border-white/50 text-white px-3 py-2 rounded cursor-pointer text-sm hover:bg-white/10 text-left">
                {{ 'shared.navbar.logout' | trans }}
              </button>
            } @else {
              <a routerLink="/auth" (click)="menuAbierto.set(false)"
                 class="bg-white/20 text-white px-3 py-2 rounded no-underline text-sm hover:bg-white/30 inline-block">
                {{ 'shared.navbar.login' | trans }}
              </a>
            }
          </div>
        </div>
      }
    </nav>
  `,
})
export class NavbarComponent {
  readonly authService = inject(AuthService);
  readonly cartService = inject(CartService);
  readonly menuAbierto = signal(false);
}
