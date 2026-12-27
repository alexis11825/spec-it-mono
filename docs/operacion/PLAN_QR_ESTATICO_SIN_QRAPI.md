# Plan: Pago con QR Estático (sin usar QRAPI) en Enzona — Tienda Online

> Nota: documento de plan. En lo ejecutable se usará el stack actual del proyecto (NestJS + TypeORM + Redis/Outbox + Angular).

---

## 1. Objetivo

Agregar al e-commerce la opción de **pago con código QR estático** (para ventas en local y/o presentación en web), **sin usar la QRAPI** de Enzona (`/qr/v1.0.0/qr/merchant` y `/qr/v1.0.0/qr/{qr_code}`).

Usar la **PaymentAPI** de Enzona, cuyo recurso para crear "recibos" (QR de pago) es:

```
POST /payments/vendor/code
```

## 2. Decisiones tomadas (confirmadas por el usuario)

1. **Sin QRAPI**: se usará el recurso de PaymentAPI para generar el QR estático.
2. **QR estático**: reutilizable, no expira por transacción (comercio).
3. **Monto libre**: el cliente introduce el monto en la app Enzona al escanear.
4. **Ubicación**: impreso en local físico **y** mostrado en web (checkout / página de pago).
5. **Conciliación**: se añaden persistencia de `merchant_op_id` / `invoice_number` y endpoint de conciliación admin.

## 3. Contexto técnico actual (verificado)

### 3.1. PaymentAPI / QRAPI ya implementados
- `libs/enzona-sdk/src/enzona.service.ts`
  - `crearPago(payload)` → `POST /payment/v1.0.0/payments`
  - `crearPagoQR(payload)` → `POST /qr/v1.0.0/qr/merchant`
  - `consultarEstadoQR(qrCode)` → `GET /qr/v1.0.0/qr/{qr_code}`
  - `completarPago(transactionId)` → `POST /payment/v1.0.0/payments/{id}/complete`
- `apps/.../payment-service/src/app/circuit-breaker.service.ts`
  - `enzonaCrearPagoQR`, `enzonaConsultarEstadoQR`, `enzonaCompletarPago`, etc.
- `apps/.../payment-service/src/app/payment-verification.service.ts`
  - `verificarEstadoQR(pago)` → dispatch QR vs Wallet.
- `apps/.../payment-service/src/app/payment.service.ts`
  - `crearPago` redirige a `crearPagoQR` si `method === 'enzona_qr'`.
  - `procesarWebhook` busca: `transactionId` → `qrCode` → `orderId`.
- `apps/.../payment-service/src/app/dto/webhook-pago.dto.ts`
  - Mapper ya mapea `vendor_identity_code` → `merchantOpId`. ✅ (Dato útil para conciliación.)

### 3.2. Gaps detectados en el código actual
- Falta fallback de búsqueda en webhook para **QR estático** usando `merchantOpId` (`vendor_identity_code`).
- La entidad `Payment` no tiene columnas explícitas `merchant_op_id` ni `invoice_number` (solo `metadata` jsonb).
- No existe método Enzona para crear QR estático (`/payments/vendor/code`).

## 4. Requisitos

### 4.1. Credenciales / configuración (OPERATIVO - pendiente de completar)
- **Consumer Key / Consumer Secret** (ya usados).
- **Merchant UUID**.
- **funding_source_uuid**: UUID de la cuenta bancaria del comercio en Enzona (necesario para `/payments/vendor/code`). ⏳ Pendiente de obtenerlo (ver §8).

### 4.2. Variables de entorno sugeridas
```
ENZONA_FUNDING_SOURCE_UUID=<uuid-cuenta-bancaria>
ENZONA_QR_STATIC_PATH=/payments/vendor/code
```

## 5. Implementación propuesta

### 5.1. Backend
1. `libs/enzona-sdk/src/enzona.service.ts`
   - Nuevo método: `crearQRStaticoComercio(dto)`:
     - `POST /payments/vendor/code`
     - Body: `{ funding_source_uuid, amount, vendor_identity_code, description, currency, payment_password }`
     - Respuesta: `{ qr_image_url, qr_code_data, ... }`
2. `circuit-breaker.service.ts`
   - Nuevo breaker envolviendo `enzona.crearQRStaticoComercio`.
3. `payment.controller.ts`
   - Nuevo endpoint: `POST /payments/qr/statico` → delega en `PaymentService.crearPagoQROstatico`.
4. `payment.service.ts`
   - `crearPagoQROstatico(...)` → crea/asegura un pago asociado y guarda `merchant_op_id`, `invoice_number`, `qrCode` (vendor), `method = 'enzona_qr'`.
5. `payment.entity.ts`
   - Añadir columnas: `merchantOpId: string` (varchar 20, nullable), `invoiceNumber: string` (varchar 50, nullable).
6. Nueva migración TypeORM:
   - `ALTER TABLE payments ADD COLUMN merchant_op_id`, `ADD COLUMN invoice_number`.
   - Índices sugeridos: `idx_payments_merchant_op_id`, `idx_payments_invoice_number`.
7. `payment.service.ts` (usar `PaymentVerificationService` para finalizar).
8. `payment.service.ts` → `procesarWebhook`: añadir fallback de búsqueda por `merchantOpId` (vendor_identity_code).

### 5.2. Conciliación
1. Endpoint admin (sugerido): `GET /payments/admin/reconcile?desde=&hasta=&orderId=`
   - Obtiene pagos locales y consulta/en compara estado Enzona (`GET /payments/{txId}` cuando hay `enzonaTransactionId`, o por ventana/merchant para QRs).
   - Reporta: pagos sin conciliar, montos distintos, estados distintos.

### 5.3. Frontend (Angular)
1. Componente para renderizar QR estático:
   - `<img [src]="qrImageUrl">` o canvas.
2. Endpoint backend para devolver el QR estático por comercio/orden.
3. Manejo de flujo: generar → mostrar → cliente escanea → paga → webhook → backend finaliza → WS → redirigir success.

## 6. Flujo resumido (QR estático sin QRAPI)

```
Admin/página genera QR estático (POST /payments/qr/statico)
        ↓
Frontend muestra qrImageUrl (monto libre / comercio)
        ↓
Cliente escanea en app Enzona → ingresa monto → paga
        ↓
Enzona → notify_url → POST /payments/webhook
        ↓
Backend: valida firma → busca pago (transactionId → qrCode → orderId → merchantOpId)
        ↓
PaymentVerificationService: verifica (para QR estático usar vendor + estado)
        ↓
Verificación: 1116 → POST /payments/{txId}/complete
        ↓
Transición atómica DB → Odoo → Outbox payment.completed → WS
        ↓
Frontend redirige a /checkout/success
```

## 7. Pasos de implementación (orden propuesto)

1. Configurar/validar `ENZONA_FUNDING_SOURCE_UUID` en `.env`.
2. Añadir SDK `crearQRStaticoComercio` + breaker.
3. Endpoint + servicio `crearPagoQROstatico`.
4. Entidad + migración `merchant_op_id` / `invoice_number`.
5. Persistir en `crearPago`.
6. Fallback webhook por `merchantOpId`.
7. Endpoint admin de conciliación.
8. Frontend (componente + estado).
9. Tests unitarios (payment-service + SDK).
10. Build/tsc.

## 8. Pasos pendientes para el usuario (OPERATIVO)

- Obtener `funding_source_uuid` (UUID de la cuenta bancaria del comercio) desde Bulevar Enzona:
  - Portal: `https://bulevar.enzona.net` (prod) / `https://bulevarsandbox.enzona.net` (sandbox)
  - Sección: Comercios → seleccionar comercio → cuenta/funding source → UUID asociado.
- Suscribir el comercio a `PaymentAPI` (y no depender de `QRAPI`).
- Configurar `notify_url` del comercio (ya debería existir para Wallet/QR actual).

## 9. Verificación proyectada

- `nx test payment-service`
- `tsc` / build backend
- `nx test checkout-qr.service` (frontend polling)
- Prueba E2E en sandbox Enzona.

## 10. Riesgos / pendientes de validación

- Exactitud del endpoint `/payments/vendor/code` (verbos, response) → validar en sandbox/Bulevar con soporte.
- `funding_source_uuid` requerido.
- Conciliación con monto libre: usar `vendor_identity_code` + monto + ventana temporal hasta unir con orders locales.
- Política de devoluciones: ya documentada — QR no reembolsa automático (409).
