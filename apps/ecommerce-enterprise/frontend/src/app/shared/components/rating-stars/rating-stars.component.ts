import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TransPipe } from '../../../core/i18n/trans.pipe';

@Component({
  selector: 'app-rating-stars',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TransPipe],
  template: `
    <div class="flex items-center gap-1" [attr.aria-label]="'shared.ratingStars.ariaLabel' | trans:{rating: ratingValue()}">
      @for (star of stars(); track $index) {
        <svg class="w-4 h-4" [class.text-yellow-400]="star.filled" [class.text-gray-300]="!star.filled" fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      }
      @if (showValue() && ratingValue() > 0) {
        <span class="text-sm text-gray-600 ml-1">{{ ratingValue().toFixed(1) }}</span>
      }
      @if (reviewCountValue() > 0) {
        <span class="text-sm text-gray-500 ml-1">({{ reviewCountValue() }})</span>
      }
    </div>
  `,
})
export class RatingStarsComponent {
  readonly rating = input<number>(0);
  readonly maxRating = input<number>(5);
  readonly showValue = input<boolean>(true);
  readonly reviewCount = input<number>(0);
  readonly size = input<'sm' | 'md' | 'lg'>('md');

  // El backend devuelve DECIMAL como string (p. ej. "4.50"), así que se fuerza a número
  protected readonly ratingValue = computed(() => {
    const n = Number(this.rating());
    return Number.isFinite(n) ? n : 0;
  });

  protected readonly reviewCountValue = computed(() => {
    const n = Number(this.reviewCount());
    return Number.isFinite(n) ? n : 0;
  });

  protected readonly stars = computed(() => {
    const r = this.ratingValue();
    const max = this.maxRating();
    const stars: { filled: boolean; half: boolean }[] = [];
    for (let i = 1; i <= max; i++) {
      stars.push({
        filled: i <= Math.floor(r),
        half: i === Math.ceil(r) && r % 1 >= 0.5,
      });
    }
    return stars;
  });
}