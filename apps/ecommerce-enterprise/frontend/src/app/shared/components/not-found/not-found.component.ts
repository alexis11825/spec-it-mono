import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import { TransPipe } from '../../../core/i18n';

@Component({
  selector: 'app-not-found',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe],
  template: `
    <div class="flex flex-col items-center justify-center py-16 text-center">
      <div class="text-6xl mb-4">{{ icono() }}</div>
      <h2 class="text-xl font-semibold text-gray-800 mb-2">{{ titulo() || ('shared.notFound.title' | trans) }}</h2>
      <p class="text-gray-500 mb-6 max-w-md">{{ mensaje() || ('shared.notFound.message' | trans) }}</p>
      @if (textoAccion()) {
        <button
          (click)="accion.emit()"
          class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors cursor-pointer border-none"
        >
          {{ textoAccion() }}
        </button>
      }
    </div>
  `,
})
export class NotFoundComponent {
  readonly icono = input('🔍');
  readonly titulo = input('');
  readonly mensaje = input('');
  readonly textoAccion = input<string>('');
  readonly accion = output<void>();
}
