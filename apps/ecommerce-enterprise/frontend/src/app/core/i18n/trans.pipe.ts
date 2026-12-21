import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslationService } from './translation.service';

@Pipe({
  name: 'trans',
  standalone: true,
  pure: true,
})
export class TransPipe implements PipeTransform {
  private readonly t = inject(TranslationService);

  transform(key: string, params?: Record<string, string | number>): string {
    return this.t.translate(key, params);
  }
}