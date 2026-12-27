# Documentación del monorepo

Índice central de la documentación de `spec-it-mono` y de la plataforma
`apps/ecommerce-enterprise`. El README principal de la aplicación está en
[`apps/ecommerce-enterprise/README.md`](../apps/ecommerce-enterprise/README.md).

## Arquitectura — [`arquitectura/`](./arquitectura/)

| Documento | Contenido |
|---|---|
| [GLOSSARY.md](./arquitectura/GLOSSARY.md) | Glosario de 50+ términos técnicos del proyecto |
| [MERMAID_BACKEND.md](./arquitectura/MERMAID_BACKEND.md) | Diagramas Mermaid de la arquitectura del backend (con SVG) |
| [MERMAID_FRONTEND.md](./arquitectura/MERMAID_FRONTEND.md) | Diagramas Mermaid de la arquitectura del frontend (con SVG) |
| [api.md](./arquitectura/api.md) | Documentación de la API de gestión de datos mock |
| [Stack-2026-Ampliado.md](./arquitectura/Stack-2026-Ampliado.md) | Guía exhaustiva del stack tecnológico 2026 (NestJS, Angular, PostgreSQL, Docker, Nx) |
| [Stack-2026-Ampliado2.md](./arquitectura/Stack-2026-Ampliado2.md) | Profundización en cinco aspectos críticos del stack |
| [stack-2026-prompt.md](./arquitectura/stack-2026-prompt.md) | Prompt maestro de referencia del stack |

## Operación — [`operacion/`](./operacion/)

| Documento | Contenido |
|---|---|
| [RUNBOOKS.md](./operacion/RUNBOOKS.md) | Índice de runbooks y reglas de intervención |
| [PROBLEMAS_COMUNES.md](./operacion/PROBLEMAS_COMUNES.md) | Catálogo de problemas comunes (causas y soluciones) por dominio: gateway, pagos/EnZona, stock/Odoo, BD, eventos, frontend, CI/CD, entorno local, seguridad y operación |
| [PROBLEMAS_COMUNES_CLIENTES.md](./operacion/PROBLEMAS_COMUNES_CLIENTES.md) | Catálogo orientado al cliente: problemas por los que se llama a soporte o se reclama, de principio a fin (registro, catálogo, carrito, pago, pedido, envío, postventa, facturación, seguridad y atención) |
| [RUNBOOK_ORDEN_ATASCADA.md](./operacion/RUNBOOK_ORDEN_ATASCADA.md) | Orden que no avanza de estado |
| [RUNBOOK_PAGO_SIN_CONFIRMAR.md](./operacion/RUNBOOK_PAGO_SIN_CONFIRMAR.md) | Pago cobrado sin confirmación en el backend |
| [RUNBOOK_DLQ_MENSAJES.md](./operacion/RUNBOOK_DLQ_MENSAJES.md) | Mensajes en Dead Letter Queue |
| [RUNBOOK_STOCK_DESCUADRADO.md](./operacion/RUNBOOK_STOCK_DESCUADRADO.md) | Stock local distinto de Odoo |
| [REINTENTOS_Y_DLQ.md](./operacion/REINTENTOS_Y_DLQ.md) | Política de reintentos, outbox y DLQ por flujo |
| [CONCILIACION_ENZONA.md](./operacion/CONCILIACION_ENZONA.md) | Conciliación EnZona ↔ orden (`yarn conciliacion:enzona`) |
| [BACKUP_RESTORE.md](./operacion/BACKUP_RESTORE.md) | Backup, restauración y registro de pruebas |
| [OBSERVABILIDAD.md](./operacion/OBSERVABILIDAD.md) | Despliegue y verificación de Prometheus, Alertmanager y Grafana |
| [SLO.md](./operacion/SLO.md) | Service Level Objectives por servicio |
| [SECURITY.md](./operacion/SECURITY.md) | Seguridad y operaciones: PCI DSS, MFA, rotación JWT, backups, TLS |
| [ROTACION_CREDENCIALES.md](./operacion/ROTACION_CREDENCIALES.md) | Runbook y checklist para rotar credenciales (Odoo, JWT, EnZona, Transfermovil, SMTP, DB, Redis) — ítem 0.1 |
| [K8S_SECRET.md](./operacion/K8S_SECRET.md) | Crear/actualizar el Secret `ecommerce-secrets` de k8s (`yarn k8s:secret`) |
| [PCI-DSS-COMPLIANCE.md](./operacion/PCI-DSS-COMPLIANCE.md) | Cumplimiento PCI DSS SAQ A y arquitectura de pagos |
| [INCIDENT_RESPONSE.md](./operacion/INCIDENT_RESPONSE.md) | Plan de respuesta a incidentes, CSIRT y playbooks |
| [migrations-guide.md](./operacion/migrations-guide.md) | Guía de migraciones de base de datos |
| [GUIA-MIGRACION-WINDOWS-A-LINUX.md](./operacion/GUIA-MIGRACION-WINDOWS-A-LINUX.md) | Migración del entorno de desarrollo a Linux |

## Decisiones de arquitectura — [`decisiones/`](./decisiones/)

| ADR | Decisión |
|---|---|
| [ADR-001](./decisiones/ADR-001-outbox-transaccional.md) | Outbox transaccional en PostgreSQL |
| [ADR-002](./decisiones/ADR-002-redis-streams-dlq.md) | Redis Streams con consumer groups y Dead Letter Queue |
| [ADR-003](./decisiones/ADR-003-qr-estatico-enzona.md) | Pago con QR estático del comercio (EnZona, sin QRAPI) |
| [ADR-004](./decisiones/ADR-004-conciliacion-enzona.md) | Conciliación EnZona ↔ orden (script de solo lectura) |

Ver también el [índice de ADR](./decisiones/README.md).

## Informes y especificaciones históricas — [`informes/`](./informes/)

Nombrados con prefijo de fecha `YYYY-MM-DD-`. Los informes son documentos
históricos: la información operativa vigente vive en `operacion/`,
`decisiones/` y el README.

| Documento | Contenido |
|---|---|
| [2026-12-10-auditoria-refactor-produccion.md](./informes/2026-12-10-auditoria-refactor-produccion.md) | Auditoría de producción y plan de refactor (C1–C4) |
| [2026-09-23-prompt-dashboard-upgrade.md](./informes/2026-09-23-prompt-dashboard-upgrade.md) | Prompt/spec del upgrade del dashboard admin |
| [2026-06-28-spec-panel-admin.md](./informes/2026-06-28-spec-panel-admin.md) | Especificación del panel administrativo (`/admin`) |
| [2026-05-08-pendientes-produccion-ecommerce.md](./informes/2026-05-08-pendientes-produccion-ecommerce.md) | Audit histórico de mayo/2026 y su estado a diciembre/2026 |
| [2026-03-19-frontend-improvements.md](./informes/2026-03-19-frontend-improvements.md) | Plan de mejoras del frontend |
| [2026-03-15-role-management-fullstack-part1.md](./informes/2026-03-15-role-management-fullstack-part1.md) | Plan de gestión de roles (parte 1) |
| [2026-03-15-role-control-app.md](./informes/2026-03-15-role-control-app.md) | Plan de aplicación de control de roles |
| [2026-03-14-miscarnicos-landing-implementation.md](./informes/2026-03-14-miscarnicos-landing-implementation.md) | Plan de implementación de la landing de MisCárnicos |
| [2026-03-14-miscarnicos-landing-design.md](./informes/2026-03-14-miscarnicos-landing-design.md) | Diseño de la landing de MisCárnicos |

## Documentación generada

- [`compodoc-frontend/`](./compodoc-frontend/) — documentación Compodoc del frontend (HTML generado).
- [`typedoc/`](./typedoc/) — documentación TypeDoc del backend (HTML generado).

## Cómo mantener el índice

- Al mover o renombrar un documento, actualiza su enlace aquí y en el README de
  la aplicación.
- Las decisiones nuevas van en `decisiones/ADR-NNN-*.md` y se registran en el
  [índice de ADR](./decisiones/README.md).
- Los informes nuevos de `informes/` usan el prefijo de fecha de creación.
- Los procedimientos operativos vigentes van en `operacion/` y se enlazan desde
  [`RUNBOOKS.md`](./operacion/RUNBOOKS.md).
