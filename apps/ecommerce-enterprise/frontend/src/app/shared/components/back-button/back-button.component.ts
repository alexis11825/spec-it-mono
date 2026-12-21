import { Component, ChangeDetectionStrategy, input, inject } from '@angular/core';
import { Location } from '@angular/common';
import { TransPipe } from '../../../core/i18n';

@Component({
  selector: 'app-back-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe],
  template: `
    <button
      (click)="volver()"
      class="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900 transition-colors cursor-pointer bg-transparent border-none p-0"
    >
      ← {{ etiqueta() || ('shared.backButton.label' | trans) }}
    </button>
  `,
})
export class BackButtonComponent {
  readonly etiqueta = input('');
  private readonly location = inject(Location);

  volver(): void {
    this.location.back();
  }
}
