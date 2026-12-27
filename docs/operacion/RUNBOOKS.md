# Runbooks de operación

Documentos cortos, con comandos copiables, para los incidentes que más se
repiten en la plataforma. Cada uno sigue la misma estructura: diagnóstico →
corrección → verificación → cuándo escalar.

| Runbook | Cuándo usarlo | Alerta relacionada |
|---|---|---|
| [Orden atascada](./RUNBOOK_ORDEN_ATASCADA.md) | Una orden no avanza de `pending`/`confirmed` a `paid` | — (detección manual/panel) |
| [Pago sin confirmar](./RUNBOOK_PAGO_SIN_CONFIRMAR.md) | El cliente pagó pero el webhook no llegó o fue rechazado | — |
| [DLQ con mensajes](./RUNBOOK_DLQ_MENSAJES.md) | Hay mensajes en la Dead Letter Queue del Outbox o de inventario | `OutboxDeadLettered`, `OutboxStalled`, `OutboxBacklog` |
| [Stock descuadrado](./RUNBOOK_STOCK_DESCUADRADO.md) | El stock local no coincide con Odoo / productos marcados "No disponible" | — (revisar `/admin/analisis?tab=stock`) |

Contexto adicional:

- [Reintentos y DLQ](../operacion/REINTENTOS_Y_DLQ.md) — política de reintentos por flujo.
- [Rotación de credenciales](./ROTACION_CREDENCIALES.md) — runbook y checklist del ítem 0.1 (Odoo, JWT, EnZona, Transfermovil, SMTP, DB/Redis).
- [Secret de Kubernetes](./K8S_SECRET.md) — crear/actualizar `ecommerce-secrets` (`yarn k8s:secret`).
- [Observabilidad](./OBSERVABILIDAD.md) — cómo desplegar y probar las alertas.
- [SLO](./SLO.md) — umbrales por servicio.
- [Backup y restauración](./BACKUP_RESTORE.md) — restauración verificada y registro de pruebas.
- [Conciliación EnZona](./CONCILIACION_ENZONA.md) — cuadre de pagos.
- [Problemas comunes](./PROBLEMAS_COMUNES.md) — catálogo de síntomas, causas y soluciones por dominio, con los casos ya vividos en este proyecto.
- [Problemas comunes de clientes](./PROBLEMAS_COMUNES_CLIENTES.md) — el mismo catálogo desde la perspectiva de soporte y reclamaciones: qué dice el cliente, qué hacer en primera línea y cuándo escalar.

## Reglas generales

1. **Primero diagnosticar, después reprocesar.** Un `payment.completed` viejo
   puede volver a tocar stock.
2. **Simular siempre** (`--dry-run`) antes de reprocesar en bloque.
3. **No restaurar backups sobre la base de trabajo** sin un segundo revisor.
4. Registrar cada intervención en el ticket/incidente con fecha y hora local.
5. Si el incidente afecta dinero o stock real, tratarlo como SEV1/SEV2 según
   [`INCIDENT_RESPONSE.md`](./INCIDENT_RESPONSE.md).