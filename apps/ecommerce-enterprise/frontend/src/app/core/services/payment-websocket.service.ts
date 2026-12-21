import { Injectable, signal, inject } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';

export interface PaymentStatusEvent {
  orderId: number;
  status: string;
  completedAt: string;
}

@Injectable({ providedIn: 'root' })
export class PaymentWebSocketService {
  private socket: Socket | null = null;
  private readonly wsUrl = environment.paymentWsUrl || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');
  readonly connected = signal(false);

  connect(): void {
    if (this.socket?.connected) return;
    this.socket = io(this.wsUrl, {
      transports: ['websocket', 'polling'],
      path: '/api/v1/socket.io',
    });
    this.socket.on('connect', () => this.connected.set(true));
    this.socket.on('disconnect', () => this.connected.set(false));
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected.set(false);
    }
  }

  onPaymentStatus(orderId: number, callback: (event: PaymentStatusEvent) => void): () => void {
    if (!this.socket) this.connect();
    const event = `payment-status-${orderId}`;
    const handler = (data: PaymentStatusEvent) => callback(data);
    this.socket!.on(event, handler);
    return () => this.socket?.off(event, handler);
  }
}
