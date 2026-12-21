import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { ToastrService } from '../../../core/services/toastr.service';

@Component({
  selector: 'app-toastr',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `
    @if (toastrService.hayMensajes()) {
      <div class="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm" aria-live="polite" role="status">
        @for (msg of toastrService.mensajes(); track msg.id) {
          <div
            [class]="clasesBase + ' ' + colores[msg.tipo]"
            role="button"
            tabindex="0"
            [attr.aria-label]="msg.mensaje + ' — cerrar'"
            (click)="toastrService.remover(msg.id)"
            (keydown.enter)="toastrService.remover(msg.id)"
          >
            <span class="flex-1">{{ msg.mensaje }}</span>
            <button
              type="button"
              class="ml-2 opacity-60 hover:opacity-100 cursor-pointer bg-transparent border-none text-inherit text-lg leading-none"
              [attr.aria-label]="'Cerrar'"
              (click)="toastrService.remover(msg.id); $event.stopPropagation()"
            >&times;</button>
          </div>
        }
      </div>
    }
  `,
})
export class ToastrComponent {
  readonly toastrService = inject(ToastrService);

  protected readonly clasesBase =
    'flex items-center px-4 py-3 rounded-lg shadow-lg text-sm cursor-pointer transition-all';

  protected readonly colores: Record<string, string> = {
    success: 'bg-green-100 text-green-800 border-l-4 border-green-500',
    error: 'bg-red-100 text-red-800 border-l-4 border-red-500',
    warning: 'bg-yellow-100 text-yellow-800 border-l-4 border-yellow-500',
    info: 'bg-blue-100 text-blue-800 border-l-4 border-blue-500',
  };
}
