import { Component, ChangeDetectionStrategy, input } from '@angular/core';

type ColorVariante = 'success' | 'warning' | 'error' | 'info' | 'default';

@Component({
  selector: 'app-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="clasesBase + ' ' + clasesColor[color()]">
      {{ texto() }}
    </span>
  `,
})
export class BadgeComponent {
  readonly texto = input.required<string>();
  readonly color = input<ColorVariante>('default');

  protected readonly clasesBase =
    'inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold';

  protected readonly clasesColor: Record<ColorVariante, string> = {
    success: 'bg-green-100 text-green-800',
    warning: 'bg-yellow-100 text-yellow-800',
    error: 'bg-red-100 text-red-800',
    info: 'bg-blue-100 text-blue-800',
    default: 'bg-gray-100 text-gray-800',
  };
}
