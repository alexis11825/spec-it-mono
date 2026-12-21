# ADR-003 — Pago con QR estático del comercio (EnZona, sin QRAPI)

- **Estado:** Aceptado (implementado; desactivado por defecto en los entornos de despliegue)
- **Fecha:** 2026-12-19 (documentado; implantado el 4 de diciembre de 2026)
- **Ámbito:** payment-service, gateway (proxy y panel admin) y frontend de `apps/ecommerce-enterprise`

## Contexto

El comercio dispone de un QR fijo impreso de EnZona. El cliente lo escanea con
la app EnZona e introduce el monto; el QR **no contiene** número de orden ni
importe, por lo que el backend debe correlacionar un cobro genérico con la orden
que está esperando pago. Se descartó depender de la QRAPI de EnZona para emitir
un QR por operación.

## Decisión

Implementar el método de pago `enzona_qr_statico` con correlación por **monto +
moneda + ventana temporal**:

1. El checkout crea la orden y llama a `POST /api/v1/payments/create` con
   `method: 'enzona_qr_statico'`.
2. `crearPagoQRStatico()` obtiene el QR del comercio (`GET
   /payments/vendor/code`, cacheado 24 h en Redis bajo
   `enzona:qr:statico:config`), crea el `Payment` en `pending_verification` y la
   `payment.transaction` de Odoo con `reference = order_<id>`.
3. El frontend muestra el QR sin countdown y abre WebSocket + polling cada 5 s.
4. El cliente paga; EnZona envía el webhook con `vendor_identity_code` y
   `amount`.
5. `procesarWebhookQRStatico()` busca candidatos por monto (tolerancia 0.001) +
   moneda + ventana (60 min por defecto), hace un claim atómico
   (`UPDATE ... WHERE enzona_transaction_id IS NULL`) y verifica en EnZona
   (Wallet: `GET /payments/{uuid}` → `POST /complete`).
6. `PaymentVerificationService.finalizar()` publica `payment.completed`,
   actualiza Odoo, notifica por WebSocket y dispara la saga de orden/inventario.
7. Si hay **0 o más de 1 candidato**, el pago se registra en
   `static_qr_payments` con estado `unassigned` y se resuelve manualmente en
   `/admin/qr-estatico` (asignar o ignorar).
8. Si el webhook no llega, un cron cada 5 min reconcilia contra `GET /payments`
   (1504/1505) por monto + ventana.
9. El QR estático se excluye del paso automático a `failed` a los 60 min.

**Datos y configuración:**

- Migración `CreateStaticQrPayments1785911000000` crea `static_qr_payments`
  (16 columnas, 5 índices; estados `unassigned`/`assigned`/`ignored`).
- Entidad `StaticQrPayment` y `StaticQrPaymentService`
  (registrar/listar/asignar/ignorar).
- Variables `ENZONA_FUNDING_SOURCE_UUID` (obligatoria si está activo) y
  `ENZONA_STATIC_QR_*` (ruta, verbo, vendor id, contraseña, moneda, ventana).
- Desactivación con `ENZONA_STATIC_QR_ENABLED=false`; en staging/producción está
  desactivado al no existir `ENZONA_FUNDING_SOURCE_UUID` (Round 27).
- Endpoints admin bajo `/api/v1/payments/qr/statico/*` (config, pendientes,
  recientes, asignar, ignorar).

## Consecuencias

- **Riesgo de ambigüedad:** dos órdenes del mismo importe en la ventana pueden
  competir por un pago; el claim atómico garantiza que solo una gana y el resto
  queda para resolución manual.
- **Operación humana:** la bandeja `/admin/qr-estatico` es parte del flujo
  normal (pagos en efectivo/ticket sin orden abierta, pagos huérfanos).
- **Reconciliación:** `yarn conciliacion:enzona` detecta `pago_sin_orden` y
  otros descuadres relacionados (ver
  [ADR-004](./ADR-004-conciliacion-enzona.md)).
- **Configuración:** el flujo no arranca sin `ENZONA_FUNDING_SOURCE_UUID`; los
  entornos sin esa variable deben mantener la bandera en `false`.

## Alternativas descartadas

- **QRAPI por operación:** genera un QR por pago con orden/monto embebidos, pero
  dependía de una API adicional de EnZona; se prefirió el QR físico ya impreso
  por el comercio y la correlación por monto/ventana.
- **Conciliación 100 % manual:** obligaría a un operador a asociar cada cobro;
  el matching automático resuelve el caso común y deja solo las excepciones.

## Referencias

- [`apps/ecommerce-enterprise/README.md`](../../apps/ecommerce-enterprise/README.md) (§ Pago con QR estático del comercio)
- [`docs/operacion/CONCILIACION_ENZONA.md`](../operacion/CONCILIACION_ENZONA.md)
- [`docs/operacion/REINTENTOS_Y_DLQ.md`](../operacion/REINTENTOS_Y_DLQ.md)
