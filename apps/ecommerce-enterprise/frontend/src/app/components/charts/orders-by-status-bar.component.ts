import { Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';

export interface OrdersByStatusData {
  draft: number;
  confirmed: number;
  paid: number;
  cancelled: number;
}

interface StatusBarRow {
  status: string;
  label: string;
  count: number;
  color: string;
}

@Component({
  selector: 'app-orders-by-status-bar',
  standalone: true,
  imports: [NgClass],
  template: `
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <h3 class="text-lg font-semibold mb-4 text-gray-800">{{ title }}</h3>
      @if (bars.length) {
        <div class="flex items-end justify-around h-56 gap-4">
          @for (b of bars; track b.status) {
            <div class="flex flex-col justify-end items-center flex-1 h-full gap-1">
              <span class="text-[11px] text-gray-500">{{ b.count }}</span>
              <div
                class="rounded-t transition-all duration-500 hover:opacity-80 w-full max-w-16"
                [ngClass]="b.color"
                [style.height.%]="heightPercent(b.count)"
                [title]="b.label + ': ' + b.count"
              ></div>
              <span class="text-xs text-gray-500 truncate w-full text-center">{{ b.label }}</span>
            </div>
          }
        </div>
      } @else {
        <p class="text-sm text-gray-500">Sin datos para mostrar.</p>
      }
    </div>
  `,
})
export class OrdersByStatusBarComponent {
  @Input() title = 'Órdenes por estado';
  @Input() data: OrdersByStatusData = { draft: 0, confirmed: 0, paid: 0, cancelled: 0 };

  get bars(): StatusBarRow[] {
    const d = this.data ?? {};
    return [
      { status: 'draft', label: 'Borrador', count: d.draft || 0, color: 'bg-gray-400' },
      { status: 'confirmed', label: 'Confirmada', count: d.confirmed || 0, color: 'bg-blue-500' },
      { status: 'paid', label: 'Pagada', count: d.paid || 0, color: 'bg-green-500' },
      { status: 'cancelled', label: 'Cancelada', count: d.cancelled || 0, color: 'bg-red-500' },
    ];
  }

  heightPercent(value: number): number {
    const max = Math.max(1, ...this.bars.map((b) => b.count));
    return Math.round((value / max) * 100);
  }
}
