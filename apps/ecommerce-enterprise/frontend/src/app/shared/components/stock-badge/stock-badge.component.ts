import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TransPipe } from '../../../core/i18n/trans.pipe';

type StockStatus = 'available' | 'low' | 'critical' | 'out';

@Component({
  selector: 'app-stock-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TransPipe],
  template: `
    @switch (status()) {
      @case ('available') {
        <span class="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-green-50 text-green-800 border border-green-100">
          <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
          </svg>
          {{ 'shared.stockBadge.inStock' | trans }}
        </span>
      }
      @case ('low') {
        <span class="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-amber-50 text-amber-800 border border-amber-100">
          <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
          </svg>
          @if (count() === 1) {
            {{ 'shared.stockBadge.lastUnit' | trans }}
          } @else {
            {{ 'shared.stockBadge.lowStock' | trans:{count: count()} }}
          }
        </span>
      }
      @case ('critical') {
        <span class="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-red-50 text-red-800 border border-red-100 animate-pulse">
          <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L11.414 10l1.293-1.293a1 1 0 001.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
          </svg>
          {{ 'shared.stockBadge.critical' | trans:{count: count()} }}
        </span>
      }
      @case ('out') {
        <span class="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-600 border border-gray-200">
          <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L4.293 4.293a1 1 0 011.414 0L10 8.586l4.293 4.293a1 1 0 011.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
          </svg>
          {{ 'shared.stockBadge.outOfStock' | trans }}
        </span>
      }
    }
  `,
})
export class StockBadgeComponent {
  readonly stock = input.required<number>();
  readonly threshold = input<number>(5);

  protected readonly status = computed((): StockStatus => {
    const stock = this.stock();
    if (stock <= 0) return 'out';
    if (stock === 1) return 'critical';
    if (stock <= this.threshold()) return 'low';
    return 'available';
  });

  protected readonly count = computed(() => this.stock());
}