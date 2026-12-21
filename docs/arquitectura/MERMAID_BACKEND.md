```mermaid
flowchart TD
    %% Core components
    subgraph Backend
        GW[API Gateway]
        MS[Micro‑services]
    end

    %% Gateway routes
    GW -->|/api/products| PS[Product Service]
    GW -->|/api/orders| OS[Order Service]
    GW -->|/api/payments| PayS[Payment Service]
    GW -->|/api/inventory| InvS[Inventory Service]
    GW -->|/api/notifications| NotS[Notification Service]
    GW -->|/api/auth| AuthS[Auth Service]

    %% Service internals
    subgraph Services[Micro‑services]
        PS --> Odoo[Odoo 18]
        OS --> RedisPub[Redis Pub/Sub]
        PayS --> EnZona[EnZona SDK]
        InvS --> RedisPub
        NotS --> RedisPub
    end

    %% Databases
    subgraph DB[Databases]
        PG[PostgreSQL]
    end
    PS --> PG
    OS --> PG
    PayS --> PG
    InvS --> PG
    NotS --> PG
    AuthS --> PG

    linkStyle 0,1,2,3 stroke:#2E86C1,stroke-width:2px;
```