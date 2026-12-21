import { WebSocketGateway, WebSocketServer, OnGatewayInit } from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:4200'],
    credentials: true,
  },
})
export class PaymentsGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(PaymentsGateway.name);

  afterInit(): void {
    this.logger.log('WebSocket Gateway de pagos inicializado');
  }

  notificarPagoCompletado(orderId: number, status: string): void {
    this.server.emit(`payment-status-${orderId}`, { orderId, status, completedAt: new Date().toISOString() });
    this.logger.log(`WebSocket: emitido payment-status-${orderId} con status=${status}`);
  }
}
