import { Component, ChangeDetectionStrategy, input } from '@angular/core';

type Tamano = 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center justify-center gap-2">
      <div [class]="clasesBase + ' ' + tamanos[tamano()]"></div>
      @if (mensaje()) {
        <p class="text-sm text-gray-500">{{ mensaje() }}</p>
      }
    </div>
  `,
  styles: [`
    .spinner {
      border: 3px solid #e5e7eb;
      border-top-color: #3b82f6;
      border-radius: 50%;
      animation: girar 0.6s linear infinite;
    }
    .spinner-sm { width: 1.25rem; height: 1.25rem; border-width: 2px; }
    .spinner-md { width: 2rem; height: 2rem; }
    .spinner-lg { width: 3rem; height: 3rem; border-width: 4px; }
    @keyframes girar { to { transform: rotate(360deg); } }
  `],
})
export class LoadingSpinnerComponent {
  readonly tamano = input<Tamano>('md');
  readonly mensaje = input<string>('');

  protected readonly clasesBase = 'spinner';
  protected readonly tamanos: Record<Tamano, string> = {
    sm: 'spinner-sm',
    md: 'spinner-md',
    lg: 'spinner-lg',
  };
}
