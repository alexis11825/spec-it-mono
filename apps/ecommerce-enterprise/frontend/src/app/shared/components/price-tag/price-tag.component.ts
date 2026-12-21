import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CupCurrencyPipe } from '../../pipes/currency.pipe';

@Component({
  selector: 'app-price-tag',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, CupCurrencyPipe],
  template: `
    <div class="flex items-center gap-2">
      <span class="text-2xl font-bold text-blue-600">
        {{ price() | cupCurrency:currency() }}
      </span>
      @if (discounted() && originalPrice()) {
        <span class="text-sm text-gray-500 line-through">
          {{ originalPrice() | cupCurrency:currency() }}
        </span>
        <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800">
          -{{ discountPercent() }}%
        </span>
      }
    </div>
  `,
})
export class PriceTagComponent {
  readonly price = input.required<number>();
  readonly originalPrice = input<number | null | undefined>(null);
  readonly currency = input<string>('CUP');

  protected readonly discounted = computed(() => {
    const orig = this.originalPrice();
    return orig != null && orig > this.price();
  });

  protected readonly discountPercent = computed(() => {
    const price = this.price();
    const orig = this.originalPrice() ?? 0;
    if (orig > price) {
      return Math.round(((orig - price) / orig) * 100);
    }
    return 0;
  });
}