# Decisiones de arquitectura (ADR)

Registro de decisiones de arquitectura de `apps/ecommerce-enterprise`. Cada ADR
documenta el contexto, la decisión, sus consecuencias y las alternativas
descartadas. Formato: `ADR-NNN-titulo-corto.md`.

| ADR | Título | Estado |
|---|---|---|
| [ADR-001](./ADR-001-outbox-transaccional.md) | Outbox transaccional en PostgreSQL | Aceptado |
| [ADR-002](./ADR-002-redis-streams-dlq.md) | Redis Streams con consumer groups y Dead Letter Queue | Aceptado |
| [ADR-003](./ADR-003-qr-estatico-enzona.md) | Pago con QR estático del comercio (EnZona, sin QRAPI) | Aceptado |
| [ADR-004](./ADR-004-conciliacion-enzona.md) | Conciliación EnZona ↔ orden (script de solo lectura) | Aceptado |

## Cómo añadir un ADR

1. Copia el formato de cualquiera de los ADR existentes.
2. Usa el siguiente número libre y un título corto en kebab-case.
3. Registra el nuevo ADR en la tabla de arriba.
4. Enlaza la decisión desde el documento operativo o de arquitectura afectado.

[← Volver al índice de documentación](../README.md)
