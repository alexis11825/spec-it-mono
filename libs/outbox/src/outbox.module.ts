import { Module, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OutboxService } from './outbox.service';
import { OutboxMensajeEntity } from './outbox-mensaje.entity';
import { RedisModule } from '@project/redis';

@Module({
  imports: [RedisModule, TypeOrmModule.forFeature([OutboxMensajeEntity])],
  providers: [OutboxService],
  exports: [OutboxService],
})
export class OutboxModule implements OnModuleInit, OnModuleDestroy {
  constructor(private readonly outboxService: OutboxService) {}

  onModuleInit() {
    this.outboxService.iniciar();
  }

  onModuleDestroy() {
    this.outboxService.detener();
  }
}
