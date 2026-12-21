import { Component, ChangeDetectionStrategy } from '@angular/core';
import { environment } from '../../../environments/environment';
import { TransPipe } from '../../core/i18n';

@Component({
  selector: 'app-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe],
  template: `
    <footer class="bg-gray-800 text-gray-300 px-4 pt-8 mt-12">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
        <div>
          <h4 class="text-white mb-2">E-Commerce Enterprise</h4>
          <p class="text-sm">{{ 'shared.footer.description' | trans }}</p>
        </div>
        <div>
          <h4 class="text-white mb-2">{{ 'shared.footer.links' | trans }}</h4>
          <ul class="list-none p-0 space-y-1">
            <li><a [href]="env.enlaces.catalogo" class="text-teal-300 no-underline hover:underline">{{ 'shared.footer.catalog' | trans }}</a></li>
            <li><a [href]="env.enlaces.carrito" class="text-teal-300 no-underline hover:underline">{{ 'shared.footer.cart' | trans }}</a></li>
            <li><a [href]="env.enlaces.cuenta" class="text-teal-300 no-underline hover:underline">{{ 'shared.footer.myAccount' | trans }}</a></li>
          </ul>
        </div>
        <div>
          <h4 class="text-white mb-2">{{ 'shared.footer.contact' | trans }}</h4>
          <p class="text-sm">{{ env.contacto.email }}</p>
          <p class="text-sm">{{ env.contacto.telefono }}</p>
        </div>
      </div>
      <div class="text-center py-4 mt-6 border-t border-gray-700 text-sm">
        <p>&copy; {{ anioActual }} E-Commerce Enterprise. {{ 'shared.footer.rights' | trans }}</p>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  readonly env = environment;
  readonly anioActual = new Date().getFullYear();
}
