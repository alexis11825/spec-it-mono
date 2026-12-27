# Flujo completo — Venta con QR estático de EnZona

Documento de referencia de la funcionalidad **«EnZona QR estático (monto libre)»**: método
de pago del checkout que cobra con el **QR del comercio** de EnZona (Payment API, **sin
QRAPI**), reutilizando el flujo Wallet y el flujo de Pago por QR ya existentes.

Fecha: 2026-12-04 · Estado: implementado, compilado, probado y migración aplicada.

---

## 1. Objetivo y decisiones de diseño

| Tema | Decisión |
|---|---|
| Ubicación de la opción | **Checkout online**, como método `enzona_qr_statico` |
| Tipo de QR | **QR único del comercio con monto libre** (el cliente escribe el monto en la app EnZona) |
| Pago no asociado | Va a una **bandeja de conciliación** en el panel admin |
| Origen de la venta | **Siempre sobre una orden existente** (se reutiliza el flujo de órdenes actual) |
| API usada | Payment API `/payments/vendor/code` (no la QRAPI `/qr/v1.0.0/qr/merchant`) |

### Diferencia clave con el QR dinámico

| | QR dinámico (`enzona_qr`) | QR estático (`enzona_qr_statico`) |
|---|---|---|
| Recurso | `POST /qr/v1.0.0/qr/merchant` | `GET /payments/vendor/code` |
| Un QR por | venta (lleva monto y `merchant_op_id`) | comercio (reutilizable, sin monto) |
| Correlación del webhook | `qr_code` → `merchant_op_id` / `order_id` | **monto + moneda + ventana temporal** |
| Caducidad | 600 s (countdown en el checkout) | **no expira** |
| Verificación de estado | QRAPI (`GET /qr/{qr_code}`) | Wallet (`GET /payments/{uuid}` → `POST /complete`) |

---

## 2. Componentes

```
Frontend (Angular)
 ├── checkout.component.ts ............ opción de pago + vista del QR
 └── checkout-qr.service.ts ........... WS + polling (sin countdown en estático)

API Gateway (NestJS, prefijo /api/v1)
 └── payment-proxy.controller.ts ...... proxy + guards/Roles('admin') de las rutas nuevas

payment-service
 ├── app.controller.ts ................ GET create / webhook / qr/statico/*
 ├── payment.service.ts
 │    ├── crearPagoQRStatico() ........ crea el pago y devuelve el QR del comercio
 │    ├── obtenerConfigQRStatico() .... QR del comercio cacheado (Redis 24 h)
 │    ├── esWebhookQRStatico() ........ detecta el webhook del QR estático
 │    ├── resolverPagoQRStatico() ..... correlación por monto + moneda + ventana
 │    └── procesarWebhookQRStatico() .. claim atómico → verifica → finaliza / bandeja
 ├── static-qr-payment.service.ts ..... bandeja: registrar / listar / asignar / ignorar
 ├── static-qr-payment.entity.ts ...... tabla static_qr_payments
 ├── payment-verification.service.ts .. verificación y finalización compartidas
 └── payment-polling.service.ts ....... cron de reconciliación por GET /payments

libs/enzona-sdk
 └── enzona.service.ts ............... obtenerQRComercio() + breaker enzonaQRComercio
```

---

## 3. Flujo feliz (extremo a extremo)

```mermaid
sequenceDiagram
    autonumber
    participant U as Cliente
    participant FE as Checkout (Angular)
    participant GW as API Gateway
    participant PS as payment-service
    participant EZ as EnZona
    participant RD as Redis / Outbox
    participant INV as inventory / order-service

    U->>FE: Elige «QR estático EnZona» y confirma
    FE->>FE: Crea la orden (order-service)
    FE->>GW: POST /api/v1/payments/create {method:'enzona_qr_statico', order_id, amount, items}
    GW->>PS: forward payments/create
    PS->>RD: get enzona:qr:statico:config (¿cacheado?)
    alt sin caché
        PS->>EZ: GET /payments/vendor/code (funding_source_uuid…)
        EZ-->>PS: qr_code / qr_image_url / vendor_identity_code
        PS->>RD: set config (TTL 24 h)
    end
    PS->>PS: Payment {status:'pending_verification', method:'enzona_qr_statico'}
    PS->>EZ: Odoo payment.transaction (reference order_N, state pending)
    PS->>RD: outbox payment.created
    PS-->>FE: {paymentId, qrCode, qrImageUrl, status:'pending_verification'}
    FE->>U: Muestra el QR del comercio (imagen o QrCodeComponent), sin countdown
    FE->>PS: polling cada 5 s (GET /payments/order/:orderId) + WebSocket

    U->>EZ: Escanea el QR desde la app e introduce el monto exacto
    EZ->>PS: POST /payments/webhook (vendor_identity_code, amount, transaction_id)
    PS->>PS: detecta QR estático → busca candidato único (monto+ventana)
    PS->>PS: claim atómico (UPDATE … WHERE enzona_transaction_id IS NULL)
    PS->>EZ: GET /payments/{uuid} → POST /payments/{uuid}/complete
    PS->>PS: finalizar('completed') — transición atómica
    PS->>RD: outbox payment.completed (con items)
    PS->>FE: WebSocket payment-status = completed
    RD->>INV: pago + saga de la orden → paid, deducción de stock
    FE->>U: Redirige a /checkout/success
```

### Paso a paso

1. **Checkout.** El cliente elige «QR estático EnZona». Se crea la orden y se llama a
   `POST /api/v1/payments/create` con `method: 'enzona_qr_statico'`, `order_id`, `amount`,
   `currency`, `items` e `idempotencyKey` opcional.
2. **Creación del pago.** `PaymentService.crearPago()` despacha a `crearPagoQRStatico()`:
   - obtiene el QR del comercio (caché Redis `enzona:qr:statico:config`, TTL 24 h);
   - crea el `Payment` con `status = 'pending_verification'`, `method = 'enzona_qr_statico'`,
     `qrCode = qrCodeData ?? vendorIdentityCode`, y `metadata` con `qrImageUrl`,
     `vendorIdentityCode`, `staticQr: true` e `items`;
   - crea la transacción en Odoo con `reference = order_<orderId>` y `state = pending`
     (misma referencia que luego usa `PaymentVerificationService.actualizarOdooSiAplica`);
   - publica `payment.created` en el Outbox;
   - responde `{ paymentId, qrCode, qrImageUrl, status: 'pending_verification' }`.
   Si llega `idempotencyKey` repetida, devuelve el pago existente.
3. **Pantalla de pago.** `CheckoutQrService.iniciarFlujoQR(orderId, paymentId, qrCode, { estatico: true, qrImageUrl })`
   muestra el QR (imagen de EnZona si existe; si no, `QrCodeComponent` con el código),
   abre el WebSocket y hace polling cada 5 s. En modo estático **no hay countdown**.
4. **Pago del cliente.** El cliente escanea el QR del comercio e introduce el monto.
5. **Webhook.** `POST /api/v1/payments/webhook` (público) → `mapEnzonaWebhookToDto()`
   (guarda el cuerpo original en `dto.rawPayload`) → `procesarWebhook()` valida la firma y:
   - busca por `transactionId` (comportamiento previo);
   - si no lo encuentra y `esWebhookQRStatico(dto)` es verdadero, delega en
     `procesarWebhookQRStatico()`.
6. **Confirmación y cierre.** Con coincidencia única: claim atómico → `verificarEstado()`
   (Wallet: `GET /payments/{uuid}` y `POST /complete`) → `finalizar('completed' | 'failed')`,
   que actualiza Odoo, publica `payment.completed`/`payment.failed`, notifica por WebSocket y
   registra el evento. El frontend redirige a la página de éxito.

---

## 4. Detección y correlación del pago

### 4.1 ¿Es un webhook del QR estático?

`esWebhookQRStatico(dto)` devuelve `true` cuando:

- el cuerpo **no** trae `qr_code` (un QR dinámico siempre lo trae), y
- trae `vendor_identity_code`, **o** su `merchant_op_id` coincide con `ENZONA_STATIC_QR_VENDOR_ID`.

### 4.2 Búsqueda del candidato (`resolverPagoQRStatico`)

Candidatos = pagos con:

- `method = 'enzona_qr_statico'`
- `status IN ('pending', 'pending_verification')`
- `enzona_transaction_id IS NULL`
- `created_at >= now() - ENZONA_STATIC_QR_WINDOW_MINUTES` (por defecto **60 min**)

y del webhook:

- **mismo monto** con tolerancia `0.001`, y
- **misma moneda** si el webhook la informa.

Reglas:

- **exactamente 1** candidato → se asocia.
- **0 candidatos** → va a la bandeja de conciliación.
- **>1 candidatos** → no se acredita a ciegas; va a la bandeja.

### 4.3 Claim atómico

```sql
UPDATE payments
   SET enzona_transaction_id = :tx, webhook_received_at = now()
 WHERE id = :id AND enzona_transaction_id IS NULL
```

Si `affected = 0`, otro webhook ya reclamó ese pago: se registra en la bandeja y se
responde `200` (idempotente). Esto evita doble acreditación ante webhooks duplicados.

---

## 5. Bandeja de conciliación (admin)

Todo pago recibido que no se pueda asociar automáticamente queda registrado en
`static_qr_payments` con `status = 'unassigned'`.

| Acción | Endpoint (vía gateway) | Efecto |
|---|---|---|
| Ver QR del comercio | `GET /api/v1/payments/qr/statico/config` | Código + imagen para imprimir |
| Listar sin asignar | `GET /api/v1/payments/qr/statico/pendientes` | Bandeja de trabajo |
| Historial reciente | `GET /api/v1/payments/qr/statico/recientes` | Últimos 50 (asignados/ignorados) |
| Asignar a una orden | `POST /api/v1/payments/qr/statico/:id/asignar` `{ orderId, force? }` | Vincula la transacción y completa el pago |
| Ignorar | `POST /api/v1/payments/qr/statico/:id/ignorar` `{ reason?, actor? }` | Marca el pago como ignorado |

Reglas de `asignar`:

1. La orden destino debe tener un pago `enzona_qr_statico` (si no, `409`).
2. Si el pago ya está `completed` → solo marca la bandeja como asignada.
3. Si el monto recibido no coincide con el de la orden → `409` salvo `force: true`
   (el panel muestra ambos montos antes de confirmar).
4. Vincula `enzona_transaction_id` y llama a `finalizar('completed')`, que publica
   `payment.completed` (Odoo, Outbox, WebSocket, saga de la orden e inventario).

Frontend: `/admin/qr-estatico` (ítem «QR estático» en el sidebar de administración).
Muestra el QR del local, la bandeja con un campo «ID de orden» + botones *Asignar* /
*Ignorar*, la casilla «Forzar asignación aunque el monto no coincida» y el historial.

---

## 6. Reconciliación automática (sin webhook)

El QR del comercio no tiene `notify_url` por transacción, así que si el webhook no llega,
`PaymentPollingService` tiene un cron **cada 5 minutos** (`reconciliarPagosQRStatico`):

1. Toma pagos `enzona_qr_statico` en `pending`/`pending_verification`, sin
   `enzona_transaction_id`, con más de **2 minutos** de antigüedad.
2. Consulta `GET /payments` (`listarPagosEnzona`) en la ventana de fechas calculada.
3. Filtra por `transaction_code` **1504/1505**, monto dentro de tolerancia y fecha dentro
   de la ventana; descarta `transaction_uuid` ya usados por otro pago y transacciones
   marcadas como *ignoradas*.
4. **Un único candidato** → claim atómico → `verificarEstado()` → `finalizar()` si procede,
   y registra el pago como `assigned` en la bandeja.
5. Si no hay coincidencia única, no hace nada (queda pendiente o en la bandeja).

Además, el QR estático se **excluye del auto-fallido a los 60 minutos** y del rechequeo
horario cuando no tiene `transaction_uuid` (su código de comercio no es consultable).

---

## 7. Verificación, estados y reembolsos

### 7.1 Verificación (`PaymentVerificationService.verificarEstado`)

- `enzona_qr_statico` **sin** `transaction_uuid` → devuelve el estado actual (no hay nada
  que consultar); así el polling del checkout no lo revierte a `pending`.
- `enzona_qr_statico` **con** `transaction_uuid` → flujo Wallet
  (`GET /payments/{uuid}` → `POST /complete`).

### 7.2 Estados del pago

| Estado | Significado |
|---|---|
| `pending_verification` | QR mostrado, esperando pago/webhook (estado inicial del estático) |
| `completed` | Pago confirmado y finalizado (Odoo + `payment.completed`) |
| `failed` | EnZona rechazó el pago |
| `refunded` | Reembolsado |

El QR estático **no expira**: no hay transición automática a `failed` por tiempo.

### 7.3 Reembolsos

El reembolso ya admitía métodos que empiezan por `enzona`; se amplió la condición de
reconciliación de `transaction_uuid` de `metodo === 'enzona_qr'` a
`metodo.startsWith('enzona_qr')`, de modo que un pago estático al que le falte el uuid
también se pueda reconciliar contra `GET /payments` antes de devolver el dinero. En el
flujo normal el uuid ya quedó guardado al confirmarse el pago.

---

## 8. Base de datos

Migración: `src/migrations/1785911000000-CreateStaticQrPayments.ts`
(aplicada → registrada como migración **#20**).

Tabla `static_qr_payments` (16 columnas):

| Columna | Tipo | Notas |
|---|---|---|
| `id` | serial PK | |
| `enzona_transaction_id` | varchar(100) NOT NULL | **único** (`uq_static_qr_payments_transaction`) |
| `vendor_identity_code` | varchar(100) | |
| `merchant_op_id` | varchar(100) | |
| `amount` | numeric(12,2) | índice `idx_static_qr_payments_amount` |
| `currency` | varchar(3) NOT NULL DEFAULT 'CUP' | |
| `status` | varchar(20) NOT NULL DEFAULT 'unassigned' | `unassigned` \| `assigned` \| `ignored` (índice) |
| `payment_id` | integer | pago local asociado |
| `order_id` | integer | orden asociada |
| `raw_payload` | jsonb | cuerpo original del webhook |
| `received_at` | timestamptz NOT NULL | índice `idx_static_qr_payments_received_at` |
| `assigned_at` / `assigned_by` | timestamptz / varchar(100) | auditoría de la asignación |
| `notes` | text | motivo al ignorar |
| `created_at` / `updated_at` | timestamptz NOT NULL | |

La tabla `payments` **no** cambió: `method` es un varchar y admite `enzona_qr_statico`;
el `qrCode` y el `metadata` existentes guardan el QR y su imagen.

---

## 9. Configuración (variables de entorno)

| Variable | Default | Uso |
|---|---|---|
| `ENZONA_STATIC_QR_ENABLED` | `true` | Si es `false`, no se exige el funding source |
| `ENZONA_FUNDING_SOURCE_UUID` | — | **Cuenta del comercio** asociada al QR (necesaria para consultar el QR en vivo a EnZona) |
| `ENZONA_STATIC_QR_VENDOR_ID` | — | `vendor_identity_code` del comercio; si no hay funding source, su valor (contenido del QR impreso) se sirve como QR estático sin llamar a EnZona |
| `ENZONA_STATIC_QR_PATH` | `{ENZONA_PAYMENT_PATH}/vendor/code` | Ruta del recurso (vacío = `/payment/v1.0.0/payments/vendor/code`) |
| `ENZONA_STATIC_QR_METHOD` | `GET` | `GET` (params) o `POST` (body) |
| `ENZONA_STATIC_QR_PASSWORD` | — | `payment_password` si EnZona lo exige |
| `ENZONA_STATIC_QR_CURRENCY` | `CUP` | Moneda del QR |
| `ENZONA_STATIC_QR_DESCRIPTION` | `Venta por QR estático` | Descripción del QR |
| `ENZONA_STATIC_QR_WINDOW_MINUTES` | `60` | Ventana para correlacionar el pago con la orden |

`EnvValidatorService` exige `ENZONA_FUNDING_SOURCE_UUID` para `payment-service` cuando la
feature está activa (`ENZONA_STATIC_QR_ENABLED !== 'false'`); para desactivarla sin
configurar la cuenta, poner `ENZONA_STATIC_QR_ENABLED=false`.

---

## 10. Ejemplos de payloads

### 10.1 Crear el pago (frontend → gateway)

```http
POST /api/v1/payments/create
Content-Type: application/json

{
  "order_id": 77,
  "amount": 25.00,
  "currency": "CUP",
  "method": "enzona_qr_statico",
  "items": [
    { "productId": 12, "quantity": 1, "price": 25.00, "name": "Producto X" }
  ],
  "idempotencyKey": "ord-77-qrstatico"
}
```

### 10.2 Respuesta

```json
{
  "paymentId": 501,
  "enzonaTransactionId": null,
  "redirectUrl": null,
  "qrCode": "enzona://comercio/vendor-1",
  "qrImageUrl": null,
  "status": "pending_verification"
}
```

### 10.3 Webhook de EnZona (QR estático)

```json
{
  "transaction_id": "tz_abc123",
  "status": "completed",
  "amount": 25.00,
  "currency": "CUP",
  "vendor_identity_code": "vendor-1",
  "merchant_op_id": "vendor-1"
}
```

Respuesta del servicio: `{ "received": true }` (siempre que la firma sea válida), tanto si
se asoció al pago como si quedó en la bandeja.

### 10.4 Asignar desde la bandeja

```http
POST /api/v1/payments/qr/statico/14/asignar
{ "orderId": 77, "force": false }
```

---

## 11. Archivos tocados

**SDK / backend**
- `libs/enzona-sdk/src/enzona.service.ts` — `obtenerQRComercio()` + `staticQrPath`
- `libs/enzona-sdk/src/enzona-mock.service.ts` — mock del QR del comercio
- `libs/env-validator/src/env-validator.service.ts` — validación de `ENZONA_FUNDING_SOURCE_UUID`
- `payment-service/src/app/payment.service.ts` — creación, webhook, correlación, caché
- `payment-service/src/app/static-qr-payment.entity.ts` *(nuevo)*
- `payment-service/src/app/static-qr-payment.service.ts` *(nuevo)*
- `payment-service/src/app/payment-verification.service.ts` — rama del estático
- `payment-service/src/app/payment-polling.service.ts` — cron de reconciliación
- `payment-service/src/app/app.controller.ts`, `app.module.ts`, `circuit-breaker.service.ts`
- `payment-service/src/app/interfaces/enzona-service.interface.ts`
- `payment-service/src/app/dto/webhook-pago.dto.ts` (`rawPayload`), `dto/crear-pago-response.dto.ts` (`qrImageUrl`)
- `apps/ecommerce-enterprise/backend/src/app/proxy/payment-proxy.controller.ts` — 5 rutas admin
- `src/migrations/1785911000000-CreateStaticQrPayments.ts` *(nuevo)*
- `.env.example`

**Frontend**
- `checkout.component.ts` — opción de pago, rama y plantilla
- `checkout-qr.service.ts` — modo estático (`estatico`, `qrImageUrl`)
- `services/payment.service.ts` — `qrImageUrl` en `CrearPagoResponse`
- `features/admin/admin-qr-estatico.component.ts` *(nuevo)*
- `features/admin/admin.service.ts`, `admin.routes.ts`, `admin-dashboard.component.ts`
- `core/i18n/translations/es-cu.ts` — claves del método y panel

**Pruebas**
- `payment.service.spec.ts`, `payment-polling.service.spec.ts`,
  `app.controller.spec.ts`, `circuit-breaker.service.spec.ts`,
  `libs/enzona-sdk/src/enzona.service.spec.ts`, `checkout-qr.service.spec.ts`

---

## 12. Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| `nx build payment-service` | OK |
| `nx build ecommerce-backend` | OK |
| `nx build ecommerce-frontend` | OK (sin avisos nuevos) |
| `nx test payment-service` | **121/121** |
| `nx test ecommerce-backend` | **1107/1107** (5 suites omitidas) |
| `nx test ecommerce-frontend` | **797/797** |
| Spec de `enzona-sdk` | **14/14** (con config Jest temporal, borrada al terminar) |
| Migración | Aplicada (#20); tabla `static_qr_payments` verificada (16 columnas + 5 índices) |

---

## 13. Requisitos operativos y validación pendiente (gate)

1. **`ENZONA_FUNDING_SOURCE_UUID`**: sin ella `payment-service` no arranca (salvo
   `ENZONA_STATIC_QR_ENABLED=false`).
2. **Semántica real de `/payments/vendor/code`**: confirmar en sandbox/Bulevar si es `GET`
   con parámetros o `POST` con cuerpo, y si admite **monto libre**. Si exigiera monto
   obligatorio, se puede cambiar `ENZONA_STATIC_QR_METHOD=POST` y pasar el monto por orden.
3. **Webhook del QR estático**: confirmar que EnZona lo envía con
   `vendor_identity_code` y `amount` hacia el `notify_url` del comercio. Si no llegara, el
   cron de reconciliación cubre el caso, pero conviene verificar el `transaction_code` real
   (hoy se asumen **1504/1505**).
4. **Migración pendiente ajena**: `AddTrackingSequence1785910200000` sigue sin aplicar
   (no forma parte de esta funcionalidad).

---

## 14. Riesgos y limitaciones

- **Monto como única correlación**: dos órdenes pendientes con el mismo monto y moneda
  simultáneas → el pago va a la bandeja (nunca se acredita a ciegas). Se resuelve
  asignándolo manualmente.
- **La bandeja solo se llena con webhooks** (o con coincidencias del cron). Si EnZona no
  notifica y el monto no coincide con ninguna orden, el pago no aparece en la bandeja; la
  mitigación es asegurar el `notify_url` y, a futuro, añadir un registro manual de cobros.
- **`transaction_code` asumido (1504/1505)** para la reconciliación por `GET /payments`; si
  el QR estático usara otro código, ajustar la constante `CODIGOS_PAGO_QR`.
- **QR que nunca expira**: un pago pendiente puede quedarse en `pending_verification`
  indefinidamente; no se marca `failed` por tiempo. El admin puede asignar o ignorar, y la
  orden puede gestionarse con el flujo de reactivación existente.
- **Imagen vs código**: si EnZona no devuelve `qr_image_url`, el frontend renderiza el QR
  con `QrCodeComponent` a partir de `qr_code`/`vendor_identity_code`; conviene validar en
  sandbox que ese texto sea efectivamente el contenido escaneable.
