import { Component, ChangeDetectionStrategy, input, viewChild, OnDestroy, AfterViewInit, ElementRef } from '@angular/core';
import QRCode from 'qrcode';
import { TransPipe } from '../../../core/i18n';

@Component({
  selector: 'app-qr-code',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TransPipe],
  template: `
    <div class="flex flex-col items-center">
      <canvas #qrCanvas class="rounded-lg border border-gray-200 shadow-sm"></canvas>
      <p class="mt-2 text-sm text-gray-500">{{ 'shared.qrCode.scanHint' | trans }}</p>
    </div>
  `,
})
export class QrCodeComponent implements AfterViewInit, OnDestroy {
  readonly data = input('');
  readonly size = input(256);

  readonly qrCanvas = viewChild<ElementRef<HTMLCanvasElement>>('qrCanvas');

  private destruido = false;

  ngAfterViewInit(): void {
    this.generateQR();
  }

  ngOnDestroy(): void {
    this.destruido = true;
  }

  private async generateQR(): Promise<void> {
    const canvas = this.qrCanvas();
    const data = this.data();
    if (!data || !canvas?.nativeElement) return;

    try {
      await QRCode.toCanvas(canvas.nativeElement, data, {
        width: this.size(),
        margin: 2,
        color: { dark: '#1a1a2e', light: '#ffffff' },
      });
    } catch (err) {
      if (!this.destruido) {
        console.error('Error generando QR:', err);
      }
    }
  }
}
