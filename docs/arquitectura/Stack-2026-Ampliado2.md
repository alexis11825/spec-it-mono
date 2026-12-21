# 🔍 Profundización Avanzada: 5 Aspectos Críticos No Cubiertos

Basándome en los últimos patrones de arquitectura 2026 y las prácticas de producción más avanzadas, aquí presento cinco áreas críticas que todo **Senior Full-Stack Architect** debe dominar pero que no fueron exploradas en la guía anterior.

```mermaid
mindmap
  root((Stack Avanzado 2026))
    Event Sourcing & CQRS
      :Patrones de agregado
      :Snapshots & Versionado
      :Reconstrucción de estado
    Microservicios Comunicación
      :Patrones de mensajería
      :Sagas & Orquestación
      :Resiliencia & Circuit Breakers
    Multi-tenancy Arquitectura
      :Modelos de datos aislados
      :Identificación de tenant
      :Escalabilidad horizontal
    Comunicación Tiempo Real
      :WebSockets & Socket.IO
      :Patrones de mensajería
      :Escalabilidad horizontal
    Integración Search Engine
      :Elasticsearch/OpenSearch
      :Indexación & Mapeo
      :Queries avanzadas
```

---

## 1. 🏛️ Event Sourcing & CQRS Avanzado con NestJS

### 1.1 Fundamentos Profundos de Event Sourcing

Event Sourcing no es solo un patrón de datos, es una **filosofía arquitectónica** que trata cada cambio de estado como un evento inmutable. A diferencia de las bases de datos tradicionales que solo almacenan el estado actual, Event Sourcing mantiene un **registro histórico completo** de todas las transiciones 【turn0search1】【turn0search2】.

**Componentes clave del flujo:**

```mermaid
flowchart LR
    A[Command Handler] --> B[Aggregate Root]
    B --> C[Domain Events]
    C --> D[Event Store]
    D --> E[Event Bus]
    E --> F[Projections]
    F --> G[Read Model]
    
    style A fill:#e1f5fe
    style D fill:#f3e5f5
    style G fill:#e8f5e8
```

### 1.2 Implementación Avanzada con NestJS

#### **Event Store con PostgreSQL**

```typescript
// libs/event-sourcing/src/lib/event-store.service.ts
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventEnvelope } from './event-envelope.interface';

@Injectable()
export class EventStoreService {
  constructor(private readonly dataSource: DataSource) {}

  async appendToStream(
    streamId: string, 
    events: DomainEvent[], 
    expectedVersion: number
  ): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Optimistic concurrency control
      const currentVersion = await this.getStreamVersion(streamId);
      if (currentVersion !== expectedVersion) {
        throw new ConcurrencyException(
          `Expected version ${expectedVersion}, but found ${currentVersion}`
        );
      }

      for (const [index, event] of events.entries()) {
        await queryRunner.manager.save(EventEntity, {
          streamId,
          version: currentVersion + index + 1,
          eventType: event.constructor.name,
          eventData: JSON.stringify(event),
          timestamp: new Date(),
          metadata: {
            correlationId: getCorrelationId(),
            causationId: getCausationId()
          }
        });
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getStream(streamId: string, fromVersion?: number): Promise<EventEnvelope[]> {
    const query = this.dataSource
      .getRepository(EventEntity)
      .createQueryBuilder('event')
      .where('event.streamId = :streamId', { streamId })
      .orderBy('event.version', 'ASC');

    if (fromVersion) {
      query.andWhere('event.version > :fromVersion', { fromVersion });
    }

    const events = await query.getMany();
    return events.map(this.toEventEnvelope);
  }
}
```

#### **Agregado con Domain Events**

```typescript
// libs/domain/src/lib/orders/order.aggregate.ts
import { AggregateRoot } from '@nestjs/cqrs';
import { OrderCreatedEvent } from './events/order-created.event';
import { OrderConfirmedEvent } from './events/order-confirmed.event';
import { OrderCancelledEvent } from './events/order-cancelled.event';

export class OrderAggregate extends AggregateRoot {
  private readonly _id: string;
  private _status: OrderStatus;
  private _items: OrderItem[];
  private _version: number = -1;

  constructor(id: string) {
    super();
    this._id = id;
  }

  // ────────────────────────────────────────────────
  // COMANDOS (Métodos que cambian estado)
  // ────────────────────────────────────────────────
  
  create(userId: string, items: OrderItem[]): void {
    if (this._version !== -1) {
      throw new Error('Order already exists');
    }
    
    // Validaciones de negocio
    if (items.length === 0) {
      throw new EmptyOrderError();
    }

    // Aplicar evento
    this.apply(
      new OrderCreatedEvent(
        this._id,
        userId,
        items,
        this.calculateTotal(items),
        new Date()
      )
    );
  }

  confirm(paymentId: string): void {
    if (this._status !== OrderStatus.PENDING) {
      throw new InvalidOrderStatusError(this._status, OrderStatus.PENDING);
    }

    this.apply(new OrderConfirmedEvent(this._id, paymentId, new Date()));
  }

  cancel(reason: string): void {
    if (this._status === OrderStatus.CANCELLED) {
      throw new OrderAlreadyCancelledError();
    }

    this.apply(new OrderCancelledEvent(this._id, reason, new Date()));
  }

  // ────────────────────────────────────────────────
  // EVENT HANDLERS (Aplican cambios de estado)
  // ────────────────────────────────────────────────
  
  onOrderCreatedEvent(event: OrderCreatedEvent): void {
    this._status = OrderStatus.PENDING;
    this._items = event.items;
    this._version++;
  }

  onOrderConfirmedEvent(event: OrderConfirmedEvent): void {
    this._status = OrderStatus.CONFIRMED;
    this._version++;
  }

  onOrderCancelledEvent(event: OrderCancelledEvent): void {
    this._status = OrderStatus.CANCELLED;
    this._version++;
  }

  // ────────────────────────────────────────────────
  // SNAPSHOT OPTIMIZATION
  // ────────────────────────────────────────────────
  
  getSnapshot(): OrderSnapshot {
    return {
      id: this._id,
      status: this._status,
      items: this._items,
      version: this._version,
      timestamp: new Date()
    };
  }

  static fromSnapshot(snapshot: OrderSnapshot): OrderAggregate {
    const aggregate = new OrderAggregate(snapshot.id);
    aggregate._status = snapshot.status;
    aggregate._items = snapshot.items;
    aggregate._version = snapshot.version;
    return aggregate;
  }
}
```

### 1.3 Patrones Avanzados de Proyección

<details>
<summary>🔧 **Implementación de Proyecciones Optimizadas**</summary>

```typescript
// apps/api-gateway/src/projections/orders-projector.service.ts
import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventStoreService } from '@event-sourcing/event-store.service';
import { TypeOrmOrderRepository } from '../infrastructure/typeorm-order.repository';

@Injectable()
export class OrdersProjectorService implements OnModuleInit {
  private isRunning = false;

  constructor(
    private readonly eventStore: EventStoreService,
    private readonly orderRepo: TypeOrmOrderRepository
  ) {}

  async onModuleInit() {
    this.startProjection();
  }

  private async startProjection(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    // Catch-up projection: process all historical events
    const streams = await this.eventStore.getAllStreams();
    
    for (const streamId of streams) {
      await this.projectStream(streamId);
    }

    // Subscribe to new events
    await this.eventStore.subscribeToAll(
      (event) => this.handleEvent(event),
      (error) => this.handleError(error)
    );
  }

  private async projectStream(streamId: string): Promise<void> {
    const events = await this.eventStore.getStream(streamId);
    let orderReadModel: OrderReadModel | null = null;

    for (const event of events) {
      orderReadModel = this.applyEvent(orderReadModel, event);
    }

    if (orderReadModel) {
      await this.orderRepo.save(orderReadModel);
    }
  }

  private applyEvent(
    current: OrderReadModel | null, 
    event: DomainEvent
  ): OrderReadModel {
    switch (event.constructor.name) {
      case 'OrderCreatedEvent':
        return {
          id: event.orderId,
          userId: event.userId,
          status: 'PENDING',
          total: event.total,
          itemCount: event.items.length,
          createdAt: event.createdAt
        };
      
      case 'OrderConfirmedEvent':
        if (!current) throw new Error('Order not found');
        return { ...current, status: 'CONFIRMED' };
      
      case 'OrderCancelledEvent':
        if (!current) throw new Error('Order not found');
        return { ...current, status: 'CANCELLED' };
      
      default:
        return current;
    }
  }
}
```

</details>

### 1.4 Versionado y Migración de Eventos

```typescript
// libs/event-sourcing/src/lib/event-versioning.service.ts
@Injectable()
export class EventVersioningService {
  private readonly migrations = new Map<string, Map<number, MigrationFunction>>();

  registerMigration(
    eventType: string, 
    fromVersion: number, 
    migrationFn: MigrationFunction
  ): void {
    if (!this.migrations.has(eventType)) {
      this.migrations.set(eventType, new Map());
    }
    this.migrations.get(eventType)!.set(fromVersion, migrationFn);
  }

  migrateEvent(event: EventEnvelope): EventEnvelope {
    const migrations = this.migrations.get(event.eventType);
    if (!migrations) return event;

    let currentVersion = event.version;
    let migratedData = event.eventData;

    while (migrations.has(currentVersion)) {
      const migrationFn = migrations.get(currentVersion)!;
      migratedData = migrationFn(migratedData);
      currentVersion++;
    }

    return {
      ...event,
      eventData: migratedData,
      version: currentVersion,
      migrationMetadata: {
        originalVersion: event.version,
        migratedAt: new Date()
      }
    };
  }
}

// Ejemplo de migración
this.eventVersioningService.registerMigration(
  'OrderCreatedEvent',
  1,
  (data: any) => ({
    ...data,
    // V1 no tenía campo currency
    currency: data.currency || 'USD',
    // V1 tenía items como array simple
    items: data.items.map(item => ({
      ...item,
      // V1 no tenía subtotal
      subtotal: item.price * item.quantity
    }))
  })
);
```

---

## 2. 🌐 Microservicios: Patrones de Comunicación Avanzados

### 2.1 Arquitectura de Referencia 2026

```mermaid
flowchart TB
    subgraph "Frontend"
        A[Angular App]
    end
    
    subgraph "API Gateway"
        B[NestJS Gateway]
        C[Rate Limiter]
        D[Auth Validator]
    end
    
    subgraph "Microservicios"
        E[Orders Service]
        F[Payments Service]
        G[Inventory Service]
        H[Notification Service]
    end
    
    subgraph "Event Bus"
        I[Redis Streams]
    end
    
    subgraph "Data Stores"
        J[(PostgreSQL)]
        K[(Redis Cache)]
    end
    
    A -->|HTTP/WebSocket| B
    B --> C
    B --> D
    B -->|gRPC| E
    B -->|REST| F
    E -->|Publish Events| I
    F -->|Subscribe Events| I
    G -->|Subscribe Events| I
    I -->|Async| H
    E --> J
    F --> J
    G --> J
    
    style B fill:#e1f5fe
    style I fill:#fff3e0
    style H fill:#e8f5e8
```

### 2.2 Implementación de Transportes Avanzados

#### **gRPC con NestJS (Alta Performance)**

```typescript
// apps/orders-service/src/main.ts
import { NestFactory } from '@nestjs/core';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';
import { join } from 'path';
import { OrdersModule } from './orders.module';

async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    OrdersModule,
    {
      transport: Transport.GRPC,
      options: {
        package: 'orders',
        protoPath: join(__dirname, 'proto/orders.proto'),
        url: 'localhost:50051',
        // Configuración avanzada para producción
        loader: {
          keepCase: true,
          longs: String,
          enums: String,
          defaults: true,
          oneofs: true
        },
        // TLS en producción
        credentials: this.makeCredentials()
      }
    }
  );
  
  await app.listen();
}

// Proto file: orders.proto
/*
syntax = "proto3";

package orders;

service OrderService {
  rpc CreateOrder(CreateOrderRequest) returns (OrderResponse);
  rpc GetOrder(GetOrderRequest) returns (OrderResponse);
  rpc UpdateOrderStatus(UpdateStatusRequest) returns (OrderResponse);
}

message CreateOrderRequest {
  string user_id = 1;
  repeated OrderItem items = 2;
}

message OrderItem {
  string product_id = 1;
  int32 quantity = 2;
  double price = 3;
}

message OrderResponse {
  string id = 1;
  string user_id = 2;
  string status = 3;
  double total = 4;
  repeated OrderItem items = 5;
  string created_at = 6;
}
*/
```

#### **Redis Streams para Event-Driven Architecture**

```typescript
// libs/redis-streams/src/lib/event-bus.service.ts
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisEventBusService implements OnModuleDestroy {
  private readonly publisher: Redis;
  private readonly subscriber: Redis;
  private readonly consumerGroups = new Map<string, string>();

  constructor() {
    this.publisher = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT) || 6379
    });
    
    this.subscriber = this.publisher.duplicate();
  }

  async publish<T extends DomainEvent>(
    stream: string, 
    event: T
  ): Promise<string> {
    const eventData = {
      id: `${event.constructor.name}:${Date.now()}:${Math.random()}`,
      type: event.constructor.name,
      data: JSON.stringify(event),
      timestamp: new Date().toISOString(),
      metadata: {
        correlationId: this.getCorrelationId(),
        source: 'orders-service',
        version: '1.0'
      }
    };

    // Redis Streams: XADD stream * field value
    return await this.publisher.xadd(
      stream,
      '*',
      'id', eventData.id,
      'type', eventData.type,
      'data', eventData.data,
      'timestamp', eventData.timestamp,
      'metadata', JSON.stringify(eventData.metadata)
    );
  }

  async subscribe<T extends DomainEvent>(
    stream: string,
    consumerGroup: string,
    handler: (event: T) => Promise<void>
  ): Promise<void> {
    // Create consumer group if not exists
    try {
      await this.subscriber.xgroup('CREATE', stream, consumerGroup, '0', 'MKSTREAM');
    } catch (error) {
      // Group already exists
    }

    // Start consuming
    this.startConsuming(stream, consumerGroup, handler);
  }

  private async startConsuming<T extends DomainEvent>(
    stream: string,
    consumerGroup: string,
    handler: (event: T) => Promise<void>
  ): Promise<void> {
    const consumerName = `${consumerGroup}:${process.pid}`;
    
    while (true) {
      try {
        // Read new messages
        const results = await this.subscriber.xreadgroup(
          'GROUP', consumerGroup, consumerName,
          'COUNT', 10,
          'BLOCK', 5000,
          'STREAMS', stream,
          '>'
        );

        if (!results) continue;

        const [_, messages] = results[0];
        
        for (const [messageId, fields] of messages) {
          try {
            const event = this.deserializeEvent(fields);
            await handler(event);
            
            // Acknowledge message
            await this.subscriber.xack(stream, consumerGroup, messageId);
          } catch (error) {
            console.error(`Error processing message ${messageId}:`, error);
            // Dead letter queue logic here
          }
        }
      } catch (error) {
        console.error('Consumer error:', error);
        await this.sleep(1000);
      }
    }
  }

  private deserializeEvent(fields: string[]): DomainEvent {
    const data = JSON.parse(fields[3]); // fields[3] is data field
    // Reconstruct event instance
    return EventFactory.create(data.type, data.data);
  }

  async onModuleDestroy(): Promise<void> {
    await this.publisher.quit();
    await this.subscriber.quit();
  }
}
```

### 2.3 Patrón Saga con Orquestación

<details>
<summary>📖 **Implementación de Saga Distribuida**</summary>

```typescript
// libs/saga-orchestrator/src/lib/order-saga.orchestrator.ts
import { Injectable } from '@nestjs/common';
import { SagaInstance, SagaStep } from './saga.interfaces';

@Injectable()
export class OrderSagaOrchestrator {
  private readonly sagaInstances = new Map<string, SagaInstance>();

  async startOrderSaga(
    orderId: string, 
    userId: string, 
    items: OrderItem[]
  ): Promise<void> {
    const sagaId = this.generateSagaId(orderId);
    
    const sagaInstance: SagaInstance = {
      sagaId,
      orderId,
      currentStep: 0,
      steps: [
        this.createReserveInventoryStep(orderId, items),
        this.createProcessPaymentStep(orderId, userId, items),
        this.createConfirmOrderStep(orderId),
        this.createNotifyUserStep(orderId, userId)
      ],
      compensations: [],
      status: 'RUNNING'
    };

    this.sagaInstances.set(sagaId, sagaInstance);
    await this.executeStep(sagaInstance);
  }

  private createReserveInventoryStep(orderId: string, items: OrderItem[]): SagaStep {
    return {
      name: 'RESERVE_INVENTORY',
      execute: async () => {
        // Call inventory service
        const response = await this.inventoryService.reserve(orderId, items);
        return response.success;
      },
      compensate: async () => {
        // Release inventory
        await this.inventoryService.release(orderId);
      }
    };
  }

  private createProcessPaymentStep(orderId: string, userId: string, items: OrderItem[]): SagaStep {
    return {
      name: 'PROCESS_PAYMENT',
      execute: async () => {
        const total = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const response = await this.paymentService.charge(userId, total, orderId);
        return response.success;
      },
      compensate: async () => {
        // Refund payment
        await this.paymentService.refund(orderId);
      }
    };
  }

  private async executeStep(sagaInstance: SagaInstance): Promise<void> {
    const currentStep = sagaInstance.steps[sagaInstance.currentStep];
    
    if (!currentStep) {
      // Saga completed successfully
      sagaInstance.status = 'COMPLETED';
      await this.publishOrderCompletedEvent(sagaInstance.orderId);
      return;
    }

    try {
      const success = await currentStep.execute();
      
      if (success) {
        sagaInstance.currentStep++;
        await this.executeStep(sagaInstance);
      } else {
        await this.compensateSaga(sagaInstance);
      }
    } catch (error) {
      console.error(`Error in step ${currentStep.name}:`, error);
      await this.compensateSaga(sagaInstance);
    }
  }

  private async compensateSaga(sagaInstance: SagaInstance): Promise<void> {
    sagaInstance.status = 'COMPENSATING';
    
    // Execute compensations in reverse order
    for (let i = sagaInstance.currentStep - 1; i >= 0; i--) {
      const step = sagaInstance.steps[i];
      try {
        await step.compensate();
      } catch (error) {
        console.error(`Compensation failed for step ${step.name}:`, error);
        // Log to dead letter queue
      }
    }
    
    sagaInstance.status = 'FAILED';
    await this.publishOrderFailedEvent(sagaInstance.orderId);
  }
}
```

</details>

---

## 3. 🏢 Multi-tenancy: Arquitectura SaaS Avanzada

### 3.1 Modelos de Aislamiento de Datos

| Modelo | Aislamiento | Costo | Complejidad | Escalabilidad |
|--------|-------------|-------|-------------|---------------|
| **Base de datos separada** | Alto | Alto | Media | Excelente |
| **Esquema compartido** | Medio | Bajo | Alta | Buena |
| **Discriminador de fila** | Bajo | Muy Bajo | Baja | Limitada |
| **Híbrido** | Configurable | Variable | Alta | Excelente |

### 3.2 Implementación con NestJS + PostgreSQL

#### **Tenant Context Middleware**

```typescript
// libs/multi-tenancy/src/lib/tenant-context.middleware.ts
import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { TenantContextService } from './tenant-context.service';

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  constructor(private readonly tenantContext: TenantContextService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    // Extract tenant ID from various sources
    const tenantId = this.extractTenantId(req);
    
    if (!tenantId) {
      return res.status(400).json({
        error: 'Tenant ID is required',
        message: 'Provide tenant ID in X-Tenant-ID header or subdomain'
      });
    }

    // Validate tenant exists and is active
    const tenant = this.tenantService.validateTenant(tenantId);
    
    if (!tenant || !tenant.active) {
      return res.status(403).json({
        error: 'Invalid tenant',
        message: 'Tenant does not exist or is inactive'
      });
    }

    // Store in request for downstream use
    req['tenantId'] = tenantId;
    req['tenant'] = tenant;
    
    // Store in AsyncLocalStorage for deep access
    this.tenantContext.setTenant({
      id: tenantId,
      name: tenant.name,
      plan: tenant.plan,
      features: tenant.features,
      database: tenant.database
    });

    next();
  }

  private extractTenantId(req: Request): string | null {
    // 1. From header (API clients)
    if (req.headers['x-tenant-id']) {
      return req.headers['x-tenant-id'] as string;
    }

    // 2. From subdomain (web clients)
    const host = req.headers.host || '';
    const subdomain = host.split('.')[0];
    if (subdomain && subdomain !== 'www' && subdomain !== 'api') {
      return subdomain;
    }

    // 3. From JWT token
    if (req.headers.authorization) {
      const token = req.headers.authorization.split(' ')[1];
      const decoded = this.jwtService.verify(token);
      return decoded.tenantId;
    }

    // 4. From query param (development only)
    if (process.env.NODE_ENV === 'development' && req.query.tenantId) {
      return req.query.tenantId as string;
    }

    return null;
  }
}
```

#### **Dynamic Database Connection**

```typescript
// libs/multi-tenancy/src/lib/tenant-connection.service.ts
import { Injectable } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';
import { TenantContextService } from './tenant-context.service';

@Injectable()
export class TenantConnectionService {
  private readonly connections = new Map<string, DataSource>();
  
  constructor(private readonly tenantContext: TenantContextService) {}

  async getTenantConnection(): Promise<DataSource> {
    const tenant = this.tenantContext.getTenant();
    
    if (!tenant) {
      throw new Error('No tenant context available');
    }

    // Check if connection already exists
    let connection = this.connections.get(tenant.id);
    
    if (!connection || !connection.isInitialized) {
      connection = await this.createConnection(tenant);
      this.connections.set(tenant.id, connection);
    }

    return connection;
  }

  private async createConnection(tenant: TenantInfo): Promise<DataSource> {
    // Different strategies based on tenancy model
    const config = this.getConnectionConfig(tenant);
    
    const dataSource = new DataSource(config);
    await dataSource.initialize();
    
    return dataSource;
  }

  private getConnectionConfig(tenant: TenantInfo): DataSourceOptions {
    // Strategy 1: Separate database per tenant
    if (tenant.database?.strategy === 'DATABASE') {
      return {
        type: 'postgres',
        host: tenant.database.host,
        port: tenant.database.port,
        username: tenant.database.username,
        password: tenant.database.password,
        database: tenant.database.name,
        entities: [__dirname + '/../../**/*.entity{.ts,.js}'],
        synchronize: false, // Use migrations in production
        logging: process.env.NODE_ENV === 'development'
      };
    }

    // Strategy 2: Shared database, separate schema
    if (tenant.database?.strategy === 'SCHEMA') {
      return {
        type: 'postgres',
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        username: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        schema: `tenant_${tenant.id}`,
        entities: [__dirname + '/../../**/*.entity{.ts,.js}'],
        synchronize: false
      };
    }

    // Strategy 3: Shared database with discriminator column
    return {
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: [__dirname + '/../../**/*.entity{.ts,.js}'],
      // Global filters for tenant isolation
      extra: {
        tenantId: tenant.id
      }
    };
  }
}
```

### 3.3 Query Scoping Automático

<details>
<summary>🔧 **TypeORM Subscriber para Aislamiento Automático**</summary>

```typescript
// libs/multi-tenancy/src/lib/tenant-subscriber.ts
import { EventSubscriber, EntitySubscriberInterface, InsertEvent, UpdateEvent, RemoveEvent, LoadEvent } from 'typeorm';
import { TenantContextService } from './tenant-context.service';

@EventSubscriber()
export class TenantSubscriber implements EntitySubscriberInterface {
  constructor(private readonly tenantContext: TenantContextService) {}

  // Before inserting, automatically set tenant_id
  beforeInsert(event: InsertEvent<any>): void {
    if (event.metadata.target instanceof TenantEntity) {
      const tenant = this.tenantContext.getTenant();
      if (tenant) {
        event.entity.tenantId = tenant.id;
      }
    }
  }

  // Before updating, ensure tenant_id hasn't changed
  beforeUpdate(event: UpdateEvent<any>): void {
    if (event.metadata.target instanceof TenantEntity) {
      const tenant = this.tenantContext.getTenant();
      if (tenant && event.entity.tenantId !== tenant.id) {
        throw new Error('Cannot modify cross-tenant data');
      }
    }
  }

  // Before removing, ensure tenant has access
  beforeRemove(event: RemoveEvent<any>): void {
    if (event.metadata.target instanceof TenantEntity) {
      const tenant = this.tenantContext.getTenant();
      if (tenant && event.entity.tenantId !== tenant.id) {
        throw new Error('Cannot remove cross-tenant data');
      }
    }
  }

  // After loading, filter out data from other tenants
  afterLoad(event: LoadEvent<any>): void {
    if (event.metadata.target instanceof TenantEntity) {
      const tenant = this.tenantContext.getTenant();
      if (tenant && event.entity.tenantId !== tenant.id) {
        // Return empty object or throw error
        return {};
      }
    }
  }
}
```

</details>

---

## 4. ⚡ Comunicación en Tiempo Real Avanzada

### 4.1 Arquitectura WebSocket Escalable

```mermaid
flowchart LR
    A[Client] -->|WebSocket| B[Load Balancer]
    B --> C[Socket.IO Server 1]
    B --> D[Socket.IO Server 2]
    B --> E[Socket.IO Server N]
    
    C --> F[Redis Adapter]
    D --> F
    E --> F
    
    F --> G[Message Broker]
    
    subgraph "Backend Services"
        H[Orders Service]
        I[Notification Service]
    end
    
    H -->|Publish Events| G
    I -->|Subscribe Events| G
    
    G -->|Broadcast| C
    G -->|Broadcast| D
    G -->|Broadcast| E
```

### 4.2 Implementación Avanzada con NestJS + Socket.IO

#### **Gateway con Autenticación y Salas**

```typescript
// apps/api-gateway/src/websocket/orders.gateway.ts
import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketServer
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { UseGuards } from '@nestjs/common';
import { JwtWebSocketGuard } from '../auth/jwt-websocket.guard';
import { TenantContextService } from '@multi-tenancy/tenant-context.service';

@WebSocketGateway({
  namespace: 'orders',
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') || '*',
    credentials: true
  },
  // Redis adapter for horizontal scaling
  adapter: createAdapter(new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT)
  }))
})
@UseGuards(JwtWebSocketGuard)
export class OrdersGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly tenantContext: TenantContextService
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    // Authenticate user
    const user = client.handshake.auth.user;
    const tenantId = client.handshake.auth.tenantId;
    
    if (!user || !tenantId) {
      client.disconnect();
      return;
    }

    // Join tenant-specific room
    await client.join(`tenant:${tenantId}`);
    
    // Join user-specific room
    await client.join(`user:${user.id}`);
    
    // Join role-based rooms if needed
    if (user.roles.includes('admin')) {
      await client.join(`tenant:${tenantId}:admins`);
    }

    console.log(`Client ${client.id} connected to tenant ${tenantId}`);
  }

  async handleDisconnect(client: Socket): Promise<void> {
    console.log(`Client ${client.id} disconnected`);
  }

  // Subscribe to order updates for specific order
  @SubscribeMessage('subscribe:order')
  async handleSubscribeOrder(
    @MessageBody() data: { orderId: string },
    @ConnectedSocket() client: Socket
  ): Promise<void> {
    const tenant = this.tenantContext.getTenant();
    
    // Verify user has access to this order
    const hasAccess = await this.ordersService.verifyAccess(
      data.orderId,
      client.handshake.auth.user.id,
      tenant.id
    );

    if (hasAccess) {
      await client.join(`order:${data.orderId}`);
      client.emit('subscribed:order', { orderId: data.orderId });
    } else {
      client.emit('error:unauthorized', { 
        message: 'No access to this order' 
      });
    }
  }

  // Unsubscribe from order updates
  @SubscribeMessage('unsubscribe:order')
  async handleUnsubscribeOrder(
    @MessageBody() data: { orderId: string },
    @ConnectedSocket() client: Socket
  ): Promise<void> {
    await client.leave(`order:${data.orderId}`);
  }

  // Broadcast order updates to subscribers
  async broadcastOrderUpdate(orderId: string, update: any): Promise<void> {
    this.server.to(`order:${orderId}`).emit('order:updated', {
      orderId,
      ...update,
      timestamp: new Date()
    });
  }

  // Broadcast to all users in tenant
  async broadcastToTenant(tenantId: string, event: string, data: any): Promise<void> {
    this.server.to(`tenant:${tenantId}`).emit(event, data);
  }

  // Broadcast to specific user across all their connections
  async broadcastToUser(userId: string, event: string, data: any): Promise<void> {
    this.server.to(`user:${userId}`).emit(event, data);
  }
}
```

#### **Manejo de Estados de Conexión**

```typescript
// apps/api-gateway/src/websocket/connection-state.service.ts
import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class ConnectionStateService {
  private readonly redis = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT)
  });

  async setUserOnline(userId: string, socketId: string): Promise<void> {
    // Track user's active connections
    await this.redis.sadd(`user:${userId}:connections`, socketId);
    await this.redis.sadd(`online_users`, userId);
    
    // Set TTL for cleanup (24 hours)
    await this.redis.expire(`user:${userId}:connections}`, 86400);
  }

  async setUserOffline(userId: string, socketId: string): Promise<void> {
    // Remove connection from user's set
    await this.redis.srem(`user:${userId}:connections`, socketId);
    
    // Check if user has any remaining connections
    const remainingConnections = await this.redis.scard(`user:${userId}:connections`);
    
    if (remainingConnections === 0) {
      // User is completely offline
      await this.redis.srem(`online_users`, userId);
      await this.redis.del(`user:${userId}:connections`);
      
      // Notify contacts that user is offline
      await this.notifyUserOffline(userId);
    }
  }

  async getOnlineUsers(): Promise<string[]> {
    return await this.redis.smembers('online_users');
  }

  async isUserOnline(userId: string): Promise<boolean> {
    return await this.redis.sismember('online_users', userId) === 1;
  }

  async getUserConnections(userId: string): Promise<string[]> {
    return await this.redis.smembers(`user:${userId}:connections`);
  }

  private async notifyUserOffline(userId: string): Promise<void> {
    // Implement logic to notify user's contacts
    // that they are now offline
  }
}
```

---

## 5. 🔍 Integración de Motores de Búsqueda Avanzados

### 5.1 Arquitectura de Búsqueda Híbrida

```mermaid
flowchart TB
    subgraph "Data Sources"
        A[(PostgreSQL<br/>Transactional Data)]
        B[(Redis Cache<br/>Hot Data)]
        C[External APIs]
    end
    
    subgraph "Ingestion Pipeline"
        D[Change Data Capture]
        E[Real-time Indexer]
        F[Bulk Indexer]
    end
    
    subgraph "Search Engine"
        G[Elasticsearch Cluster]
        H[OpenSearch Cluster]
    end
    
    subgraph "Query Layer"
        I[Query Processor]
        J[Aggregation Engine]
        K[Personalization]
    end
    
    subgraph "Clients"
        L[Angular Frontend]
        M[Mobile App]
    end
    
    A -->|CDC Events| D
    B -->|Key Changes| E
    C -->|Webhooks| E
    
    D -->|Batch Updates| F
    E -->|Real-time Updates| G
    F -->|Bulk Updates| G
    
    G --> I
    H --> I
    I --> J
    I --> K
    
    J --> L
    K --> M
```

### 5.2 Implementación con NestJS + Elasticsearch

#### **Servicio de Búsqueda Avanzado**

```typescript
// libs/search-engine/src/lib/search.service.ts
import { Injectable } from '@nestjs/common';
import { ElasticsearchService } from '@nestjs/elasticsearch';
import { SearchDto, SearchResult, SearchAggregation } from './search.interfaces';

@Injectable()
export class SearchService {
  constructor(private readonly elasticsearchService: ElasticsearchService) {}

  async indexDocument<T>(
    index: string,
    id: string,
    document: T
  ): Promise<void> {
    await this.elasticsearchService.index({
      index,
      id,
      document: {
        ...document,
        // Add metadata for filtering
        indexed_at: new Date(),
        version: 1
      }
    });
  }

  async bulkIndex<T>(
    index: string,
    documents: Array<{ id: string; document: T }>
  ): Promise<void> {
    const body = documents.flatMap(({ id, document }) => [
      { index: { _index: index, _id: id } },
      document
    ]);

    await this.elasticsearchService.bulk({ body });
  }

  async search(searchDto: SearchDto): Promise<SearchResult> {
    const query = await this.buildQuery(searchDto);
    
    const response = await this.elasticsearchService.search({
      index: searchDto.index,
      body: {
        query,
        from: (searchDto.page - 1) * searchDto.size,
        size: searchDto.size,
        sort: this.buildSort(searchDto.sort),
        aggs: this.buildAggregations(searchDto.aggregations),
        highlight: {
          fields: {
            '*': { pre_tags: ['<em>'], post_tags: ['</em>'] }
          }
        }
      }
    });

    return this.transformResponse(response, searchDto);
  }

  private async buildQuery(searchDto: SearchDto): Promise<any> {
    const must = [];
    const filter = [];
    const should = [];

    // Text search
    if (searchDto.query) {
      must.push({
        multi_match: {
          query: searchDto.query,
          fields: ['title^3', 'description^2', 'tags^2', 'content'],
          fuzziness: 'AUTO',
          operator: 'and'
        }
      });
    }

    // Filters
    if (searchDto.filters) {
      for (const [field, value] of Object.entries(searchDto.filters)) {
        if (Array.isArray(value)) {
          filter.push({ terms: { [field]: value } });
        } else {
          filter.push({ term: { [field]: value } });
        }
      }
    }

    // Date range
    if (searchDto.dateRange) {
      filter.push({
        range: {
          created_at: {
            gte: searchDto.dateRange.from,
            lte: searchDto.dateRange.to
          }
        }
      });
    }

    // Geo distance
    if (searchDto.location) {
      filter.push({
        geo_distance: {
          distance: `${searchDto.location.radius}km`,
          location: {
            lat: searchDto.location.lat,
            lon: searchDto.location.lon
          }
        }
      });
    }

    return {
      bool: {
        must,
        filter,
        should
      }
    };
  }

  private buildSort(sort?: Array<{ field: string; order: 'asc' | 'desc' }>): any[] {
    if (!sort) {
      return [{ _score: { order: 'desc' } }];
    }

    return sort.map(({ field, order }) => ({
      [field]: { order }
    }));
  }

  private buildAggregations(aggregations?: SearchAggregation[]): any {
    if (!aggregations) return {};

    const aggs = {};
    for (const agg of aggregations) {
      switch (agg.type) {
        case 'terms':
          aggs[agg.name] = {
            terms: { field: agg.field, size: agg.size || 10 }
          };
          break;
        case 'range':
          aggs[agg.name] = {
            range: {
              field: agg.field,
              ranges: agg.ranges
            }
          };
          break;
        case 'date_histogram':
          aggs[agg.name] = {
            date_histogram: {
              field: agg.field,
              calendar_interval: agg.interval
            }
          };
          break;
      }
    }
    return aggs;
  }

  private transformResponse(response: any, searchDto: SearchDto): SearchResult {
    const hits = response.body.hits.hits;
    const aggregations = response.body.aggregations || {};

    return {
      items: hits.map(hit => ({
        id: hit._id,
        score: hit._score,
        ...hit._source,
        highlight: hit.highlight
      })),
      total: response.body.hits.total.value,
      page: searchDto.page,
      size: searchDto.size,
      aggregations,
      took: response.body.took,
      maxScore: response.body.hits.max_score
    };
  }
}
```

#### **Sincronización de Datos con PostgreSQL**

<details>
<summary>🔧 **Change Data Capture (CDC) para Indexación Automática**</summary>

```typescript
// libs/search-engine/src/lib/cdc.service.ts
import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Client } from 'pg';
import { SearchService } from './search.service';

@Injectable()
export class CdcService implements OnModuleInit {
  private readonly client: Client;
  private readonly tableName = 'orders';
  private readonly indexName = 'orders';

  constructor(
    private readonly dataSource: DataSource,
    private readonly searchService: SearchService
  ) {
    this.client = new Client({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME
    });
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
    await this.setupReplicationSlot();
    await this.startListening();
  }

  private async setupReplicationSlot(): Promise<void> {
    // Create logical replication slot
    await this.client.query(`
      SELECT pg_create_logical_replication_slot('orders_slot', 'wal2json')
      WHERE NOT EXISTS (
        SELECT 1 FROM pg_replication_slots 
        WHERE slot_name = 'orders_slot'
      );
    `);
  }

  private async startListening(): Promise<void> {
    // Start logical replication
    const copyFrom = `
      START_REPLICATION SLOT orders_slot LOGICAL 0/0 
      (format-version '2', pretty-print 'true')
    `;
    
    const stream = await this.client.query(copyFrom);
    
    stream.on('data', async (chunk: Buffer) => {
      const data = chunk.toString();
      if (data.includes('wal2json')) {
        await this.processWal2JsonData(data);
      }
    });

    stream.on('error', (error) => {
      console.error('CDC stream error:', error);
    });
  }

  private async processWal2JsonData(data: string): Promise<void> {
    try {
      // Parse wal2json format
      const changes = this.parseWal2Json(data);
      
      for (const change of changes) {
        switch (change.action) {
          case 'I': // Insert
            await this.searchService.indexDocument(
              this.indexName,
              change.data.id,
              this.transformForSearch(change.data)
            );
            break;
            
          case 'U': // Update
            await this.searchService.indexDocument(
              this.indexName,
              change.data.id,
              this.transformForSearch(change.data)
            );
            break;
            
          case 'D': // Delete
            await this.searchService.deleteDocument(
              this.indexName,
              change.data.id
            );
            break;
        }
      }
    } catch (error) {
      console.error('Error processing CDC data:', error);
    }
  }

  private parseWal2Json(data: string): any[] {
    // Implementation to parse wal2json format
    // This is a simplified example
    const lines = data.split('\n');
    const changes = [];
    
    for (const line of lines) {
      if (line.includes('wal2json')) {
        try {
          const jsonStart = line.indexOf('{');
          const jsonEnd = line.lastIndexOf('}');
          if (jsonStart !== -1 && jsonEnd !== -1) {
            const jsonData = JSON.parse(line.substring(jsonStart, jsonEnd + 1));
            changes.push(jsonData);
          }
        } catch (error) {
          // Ignore parse errors
        }
      }
    }
    
    return changes;
  }

  private transformForSearch(data: any): any {
    // Transform PostgreSQL data to search-friendly format
    return {
      id: data.id,
      orderNumber: data.order_number,
      userId: data.user_id,
      status: data.status,
      total: parseFloat(data.total),
      currency: data.currency,
      itemCount: data.item_count,
      createdAt: new Date(data.created_at),
      updatedAt: new Date(data.updated_at),
      // Add computed fields for search
      searchText: this.generateSearchText(data),
      tags: this.generateTags(data)
    };
  }

  private generateSearchText(data: any): string {
    return [
      data.order_number,
      data.user_name,
      data.status,
      data.notes
    ].filter(Boolean).join(' ');
  }

  private generateTags(data: any): string[] {
    const tags = [data.status];
    if (data.is_priority) tags.push('priority');
    if (data.total > 1000) tags.push('high-value');
    return tags;
  }
}
```

</details>

---

## 📊 Comparativa de Enfoques y Recomendaciones

| Aspecto | Complejidad | Rendimiento | Escalabilidad | Caso de Uso Ideal |
|---------|-------------|-------------|---------------|-------------------|
| **Event Sourcing** | Alta | Excelente | Excelente | Sistemas financieros, auditoría completa |
| **Microservicios** | Muy Alta | Variable | Excelente | Equipos grandes, dominios complejos |
| **Multi-tenancy** | Media-Alta | Buena | Excelente | SaaS B2B, plataformas multi-cliente |
| **WebSockets** | Media | Excelente | Buena | Chat, notificaciones, dashboards en vivo |
| **Search Engine** | Media | Excelente | Excelente | Búsqueda compleja, analytics, logging |

### 🎯 **Recomendaciones por Escenario:**

1. **Startups/Proyectos Pequeños:** Comienza con monolito modular + PostgreSQL. Añade Redis para cache y sesiones. Implementa búsqueda con PostgreSQL full-text search.

2. **SaaS B2B:** Implementa multi-tenancy desde el inicio (esquema compartido). Usa Redis para cache de datos por tenant. Considera Elasticsearch cuando la búsqueda sea crítica.

3. **Sistemas Financieros/Healthcare:** Event Sourcing es esencial para auditoría y cumplimiento. Implementa CQRS para separar lecturas de escrituras.

4. **Plataformas Sociales/Marketplace:** Microservicios con comunicación event-driven. WebSockets para actualizaciones en tiempo real. Elasticsearch para búsqueda de productos/usuarios.

5. **Enterprise/Escala Masiva:** Todos los patrones anteriores. Considera service mesh (Istio), Kubernetes, y observabilidad completa con OpenTelemetry.

---

## 🔮 Tendencias Futuras (2027+)

1. **Edge Computing:** Despliegue de microservicios en edge locations para latencia ultra-baja.
2. **AI-Native Architecture:** Integración nativa de LLMs y modelos de IA en la arquitectura.
3. **Quantum-Resistant Security:** Migración gradual a algoritmos criptográficos resistentes a computación cuántica.
4. **Zero-Trust Networking:** Implementación de zero-trust en todas las comunicaciones entre servicios.
5. **Sustainable Computing:** Optimización energética como criterio de diseño arquitectónico.

---

Esta profundización representa el siguiente nivel de madurez arquitectónica. Cada patrón debe evaluarse contra las necesidades específicas del proyecto, el equipo y las restricciones de negocio. La clave está en **empezar simple y evolucionar incrementalmente**, añadiendo complejidad solo cuando los beneficios superen claramente los costos operativos.