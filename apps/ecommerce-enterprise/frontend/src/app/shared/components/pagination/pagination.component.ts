import { Component, ChangeDetectionStrategy, computed, input, output } from '@angular/core';
import { TransPipe } from '../../../core/i18n';

/**
 * Controles de paginación reutilizables para las tablas del panel.
 * El componente no guarda estado: la página y el tamaño los controla el padre.
 */
@Component({
  selector: 'app-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe],
  template: `
    @if (total() > 0) {
      <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
        <div class="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span>
            {{ 'admin.pagination.showing' | trans }} {{ desde() }}–{{ hasta() }}
            {{ 'admin.pagination.of' | trans }} {{ total() }}
          </span>
          <label class="flex items-center gap-1">
            <select
              [value]="pageSize()"
              (change)="onPageSize($any($event.target).value)"
              class="border rounded px-2 py-1 text-xs bg-white"
              [attr.aria-label]="'admin.pagination.perPage' | trans">
              @for (size of pageSizes(); track size) {
                <option [value]="size">{{ size }}</option>
              }
            </select>
            <span>{{ 'admin.pagination.perPage' | trans }}</span>
          </label>
        </div>

        <div class="flex items-center gap-1">
          <button
            type="button"
            (click)="ir(1)"
            [disabled]="paginaActual() <= 1"
            class="px-2 py-1 border rounded text-xs hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
            [attr.aria-label]="'admin.pagination.first' | trans">«</button>
          <button
            type="button"
            (click)="ir(paginaActual() - 1)"
            [disabled]="paginaActual() <= 1"
            class="px-2 py-1 border rounded text-xs hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
            [attr.aria-label]="'admin.pagination.prev' | trans">←</button>

          @for (p of paginas(); track $index) {
            @if (p === -1) {
              <span class="px-1 text-xs text-gray-400">…</span>
            } @else {
              <button
                type="button"
                (click)="ir(p)"
                [class]="p === paginaActual()
                  ? 'px-2 py-1 border rounded text-xs bg-blue-600 text-white border-blue-600'
                  : 'px-2 py-1 border rounded text-xs hover:bg-gray-100'">
                {{ p }}
              </button>
            }
          }

          <button
            type="button"
            (click)="ir(paginaActual() + 1)"
            [disabled]="paginaActual() >= totalPaginas()"
            class="px-2 py-1 border rounded text-xs hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
            [attr.aria-label]="'admin.pagination.next' | trans">→</button>
          <button
            type="button"
            (click)="ir(totalPaginas())"
            [disabled]="paginaActual() >= totalPaginas()"
            class="px-2 py-1 border rounded text-xs hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
            [attr.aria-label]="'admin.pagination.last' | trans">»</button>
        </div>
      </div>
    }
  `,
})
export class PaginationComponent {
  readonly pagina = input<number>(1);
  readonly pageSize = input<number>(20);
  readonly total = input<number>(0);
  readonly pageSizes = input<number[]>([10, 20, 50, 100]);

  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.total() / Math.max(1, this.pageSize()))),
  );

  readonly paginaActual = computed(() =>
    Math.min(Math.max(1, this.pagina()), this.totalPaginas()),
  );

  readonly desde = computed(() =>
    this.total() === 0 ? 0 : (this.paginaActual() - 1) * this.pageSize() + 1,
  );

  readonly hasta = computed(() =>
    Math.min(this.paginaActual() * this.pageSize(), this.total()),
  );

  /** Números de página visibles, con -1 como separador elíptico. */
  readonly paginas = computed<number[]>(() => {
    const totalPaginas = this.totalPaginas();
    const actual = this.paginaActual();
    const visibles: number[] = [1];

    for (let p = actual - 1; p <= actual + 1; p++) {
      if (p > 1 && p < totalPaginas) visibles.push(p);
    }
    if (totalPaginas > 1) visibles.push(totalPaginas);

    const ordenadas = [...new Set(visibles)].sort((a, b) => a - b);
    const conSeparadores: number[] = [];
    ordenadas.forEach((p, i) => {
      if (i > 0 && p - ordenadas[i - 1] > 1) conSeparadores.push(-1);
      conSeparadores.push(p);
    });
    return conSeparadores;
  });

  ir(pagina: number): void {
    const destino = Math.min(Math.max(1, pagina), this.totalPaginas());
    if (destino !== this.pagina()) this.pageChange.emit(destino);
  }

  onPageSize(valor: string): void {
    const nuevo = Number(valor);
    if (Number.isFinite(nuevo) && nuevo > 0 && nuevo !== this.pageSize()) {
      this.pageSizeChange.emit(nuevo);
    }
  }
}
