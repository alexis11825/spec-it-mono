# spec-it-mono

Monorepo Nx de la plataforma de comercio electrónico: **Angular 20** (frontend),
**NestJS 11** (API Gateway + microservicios), **Odoo 18** (ERP) y Redis
(Streams + cache).

## Contenido

- `apps/ecommerce-enterprise/` — plataforma principal (backend + frontend).
  Ver el [README de ecommerce-enterprise](./apps/ecommerce-enterprise/README.md).
- `apps/supermarket/` — clon estático de referencia.
- `libs/` — librerías compartidas (`outbox`, `redis`, `odoo-client`, `enzona-sdk`,
  `observability`, `nestjs-bootstrap`, `db`, `health`, `service-auth`, etc.).
- `scripts/` — utilidades operativas (conciliación EnZona, DLQ del outbox, backups, alertas).
- `k8s/`, `docker-compose*.yml`, `grafana/`, `prometheus.yml` — despliegue y monitoring.

## Documentación

Toda la documentación está indexada en [`docs/README.md`](./docs/README.md):

- [`docs/arquitectura/`](./docs/arquitectura/) — glosario, diagramas y stack.
- [`docs/operacion/`](./docs/operacion/) — runbooks, reintentos y DLQ, conciliación,
  backup, observabilidad, SLO y seguridad. Empieza por
  [`RUNBOOKS.md`](./docs/operacion/RUNBOOKS.md).
- [`docs/decisiones/`](./docs/decisiones/) — ADR (outbox, Redis Streams con DLQ,
  QR estático de EnZona, conciliación).
- [`docs/informes/`](./docs/informes/) — informes y especificaciones históricas
  con prefijo de fecha.

## Comandos frecuentes

```bash
# Arranque de desarrollo (ver scripts en la raíz y README de la app)
yarn nx run ecommerce-backend:serve
yarn nx serve ecommerce-frontend

# Operación
yarn outbox:dlq                 # mensajes en DLQ del outbox
yarn outbox:dlq --inventory     # DLQ de inventario
yarn conciliacion:enzona --desde 2026-12-01 --json informe.json
```

Los detalles de cada flujo están en [`docs/operacion/`](./docs/operacion/).
