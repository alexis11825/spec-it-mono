import { Component, Input } from '@angular/core';

export interface RevenueBarRow {
  date: string;
  revenue: number;
  orderCount: number;
}

@Component({
  selector: 'app-revenue-bar',
  standalone: true,
  template: `
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <h3 class="text-lg font-semibold mb-4 text-gray-800">{{ title }}</h3>
      @if (rows.length) {
        <div class="flex items-end justify-around h-56 gap-2">
          @for (r of rows; track r.date) {
            <div class="flex flex-col justify-end items-center flex-1 h-full gap-1">
              <span class="text-[11px] text-gray-500">{{ formatRevenue(r.revenue) }}</span>
              <div
                class="bg-indigo-500 rounded-t transition-all duration-500 hover:opacity-80 w-full max-w-12"
                [style.height.%]="heightPercent(r.revenue)"
                [title]="r.date + ': ' + formatRevenue(r.revenue)"
              ></div>
              <span class="text-xs text-gray-500 truncate w-full text-center">{{ shortDate(r.date) }}</span>
            </div>
          }
        </div>
      } @else {
        <p class="text-sm text-gray-500">Sin datos para mostrar.</p>
      }
    </div>
  `,
})
export class RevenueBarComponent {
  @Input() title = 'Ingresos por día';
  @Input() rows: RevenueBarRow[] = [];
  @Input() currency = 'CUP';

  heightPercent(value: number): number {
    const max = Math.max(1, ...this.rows.map((r) => r.revenue));
    return Math.round((value / max) * 100);
  }

  formatRevenue(value: number): string {
    return `${Number(value || 0).toLocaleString('es-CU')} ${this.currency}`;
  }

  shortDate(date: string): string {
    if (!date) return '';
    const d = new Date(`${date}T00:00:00`);
    return d.toLocaleDateString('es-CU', { day: '2-digit', month: '2-digit' });
  }
}
