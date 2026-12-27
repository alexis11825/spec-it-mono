# Flujo de Pago Completo con EnZona - Documentación para Depuración

Este documento describe el flujo completo de pago a través de EnZona en el proyecto ecommerce-enterprise, mostrando exactamente qué datos se envían y reciben en cada paso. Está diseñado para ayudar a validar que desde el punto de vista de la aplicación el código es correcto cuando los pagos no llegan al banco.

## Visión General del Flujo

```
Frontend Angular → Backend Payment Service (NestJS) → EnZona API (WSO2 Gateway) 
                              ↓
                   ← EnZona Webhook ← Backend Payment Service ← Outbox/Redis → Inventory Service, Odoo
```

## 1. Paso Inicial: Frontend → Backend

### Endpoint: `POST /payments/create`
### Controlador: `AppController.crearPago()`

#### Datos que envía el Frontend (ejemplo típico):
```json
{
  "orderId": 123,
  "amount": 150.75,
  "currency": "CUP",
  "method": "enzona",
  "description": "Pago orden 123",
  "return_url": "https://tienda.example.com/pago/exitoso",
  "cancel_url": "https://tienda.example.com/pago/cancelado",
  "items": [
    {
      "productId": 456,
      "quantity": 2,
      "price": 25.50,
      "name": "Producto A",
      "description": "Descripción del producto A",
      "tax": 0.01
    },
    {
      "productId": 789,
      "quantity": 1,
      "price": 99.75,
      "name": "Producto B",
      "description": "Descripción del producto B",
      "tax": 0.01
    }
  ],
  "idempotencyKey": "idem_abc123_123",
  "metadata": {
    "origen": "web",
    "sessionId": "sess_xyz789"
  }
}
```

#### Validación en el Controlador:
- Todos los campos numéricos se convierten con `safeNumber()` y deben ser finitos
- Los strings se validan para no estar vacíos
- Los items se mapean asegurando que `productId` y `quantity` sean números
- Se crea una instancia de `CrearPagoDto` con los datos validados

## 2. Servicio de Pagos: Mapeo a Payload de EnZona

### Método: `PaymentService.crearPago()` → `toEnzonaPayload()`

#### Transformación Exacta que Aplica el Backend:

**Conversión de Moneda:**
- `CUP` → `CUP` (sin cambio)
- `MLC` o `USD` → `USD` (EnZona solo acepta CUP o USD)
- Ejemplo: si `currency: "MLC"` → payload.currency = "USD"

**Cálculo de Amount y Detalles (Checksum Requerido por EnZona):**
EnZona requiere que el total sea exactamente: 
`sum(price*quantity) + shipping + tax - discount + tip`
Y cada detalle debe ser ≥ 0.01

```typescript
const total = round2(Number(dto.amount)); // 150.75
const tax = 0.01;
const discount = round2(Math.max(0.01, dto.discountAmount ?? 0.01)); // 0.01 si no hay descuento
const tip = 0.01;
// itemTotal = total - shipping - tax + discount - tip (con shipping=0.01 inicial)
const itemTotal = round2(total - 0.01 - tax + discount - tip); // 150.75 - 0.01 - 0.01 + 0.01 - 0.01 = 150.73
```

**Construcción de Items:**
```typescript
// Si hay items en el DTO:
const rawSubtotal = round2(dto.items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0));
// Ejemplo: (25.50*2) + (99.75*1) = 51.00 + 99.75 = 150.75
const scale = rawSubtotal > 0 ? itemTotal / rawSubtotal : 1; // 150.73 / 150.75 ≈ 0.99987
items = dto.items.map((item) => ({
  name: sanitize(item.name ?? `Producto ${item.productId}`), // Elimina # y -
  description: sanitize(item.description ?? `Producto ${item.productId}`),
  quantity: Number(item.quantity),
  price: round2(Number(item.price) * scale), // Precio ajustado para hacer el checksum
  tax: 0.01, // Siempre 0.01 mínimo para EnZona
}));
```

**Ajuste de Shipping para el Checksum:**
```typescript
const itemsSubtotal = round2(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
// Ajusta shipping para que el total coincida exactamente
const shipping = round2(Math.max(0.01, total - itemsSubtotal - tax + discount - tip));
```

**Generación de merchant_op_id (REQUISITO CRÍTICO - 12 dígitos exactos):**
EnZona rechaza con error 4082 si no tiene exactamente 12 dígitos
```typescript
const r = crypto.randomInt(100000000, 999999999); // 9 dígitos aleatorios (ej: 123456789)
const merchantOpId = r * 1000 + (dto.orderId % 1000); // Siempre 12 dígitos
// Ejemplo: 123456789 * 1000 + (123 % 1000) = 123456789000 + 123 = 123456789123
const invoiceNumber = merchantOpId + 1; // Para referencia interna
```

#### Payload Final Envía a EnZona:
```json
{
  "description": "Pago orden 123",
  "currency": "CUP",
  "amount": {
    "total": "150.75",
    "details": {
      "shipping": "0.01",
      "tax": "0.01", 
      "discount": "0.01",
      "tip": "0.01"
    }
  },
  "items": [
    {
      "name": "Producto A",
      "description": "Descripción del producto A",
      "quantity": 2,
      "price": "25.49", // Ajustado por escala
      "tax": "0.01"
    },
    {
      "name": "Producto B", 
      "description": "Descripción del producto B",
      "quantity": 1,
      "price": "99.74", // Ajustado por escala
      "tax": "0.01"
    }
  ],
  "merchant_op_id": "123456789123",
  "invoice_number": "123456789124",
  "return_url": "https://tienda.example.com/pago/exitoso",
  "cancel_url": "https://tienda.example.com/pago/cancelado",
  "terminal_id": 12121
}
```

**Importante:** Todos los valores monetarios se envían como **strings con 2 decimales** (ej: "150.75" no 150.75) - EnZona rechaza los números con error 4082 si no son strings.

## 3. Llamada a EnZona API

### Servicio Real: `EnzonaService.crearPago()`
### Servicio Mock (cuando `ENZONA_MOCK=true`): `EnzonaMockService.crearPago()`

#### Endpoint EnZona Real:
```
POST https://api.enzona.net/payment/v1.0.0/payments
Headers:
  Authorization: Bearer <access_token>
  Content-Type: application/json
  X-Merchant-UUID: <tu_merchant_uuid>
```

#### Proceso de Autenticación (EnzonaService):
1. Obtiene token usando `client_credentials` grant type
2. Credenciales: `CONSUMER_KEY:CONSUMER_SECRET` en base64
3. Scope: `enzona_business_payment enzona_business_qr`
4. Endpoint token: `POST https://api.enzona.net/token`

#### Respuesta Exitosa de EnZona (JSON):
```json
{
  "transaction_uuid": "tz_abc123_def456",
  "status_code": 1100,
  "status_denom": "pending",
  "description": "Payment created successfully",
  "invoice_number": "INV123456",
  "merchant_op_id": "123456789123",
  "amount": {
    "total": "150.75",
    "details": {
      "shipping": "0.01",
      "tax": "0.01",
      "discount": "0.01",
      "tip": "0.01"
    }
  },
  "items": [
    // ... items con mismo formato
  ],
  "links": [
    {
      "rel": "self",
      "method": "GET",
      "href": "https://api.enzona.net/payment/v1.0.0/payments/tz_abc123_def456"
    },
    {
      "rel": "confirm", 
      "method": "PUT",
      "href": "https://api.enzona.net/payment/v1.0.0/payments/tz_abc123_def456/confirm"
    },
    {
      "rel": "redirect",
      "method": "REDIRECT", 
      "href": "https://pay.enzona.cu/tz_abc123_def456"
    }
  ]
}
```

#### Respuesta de EnZona (Mock Service - cuando ENZONA_MOCK=true):
```json
{
  "id": "tz_mock_1704051234_abc123",
  "status": "pending", 
  "redirect_url": "http://localhost:3003/api/v1/payments/mock-complete?transaction_id=tz_mock_1704051234_abc123&order_id=123",
  "qr_code": "enzona://pay/tz_mock_1704051234_abc123",
  "created_at": "2026-10-05T10:30:34.123Z",
  "amount": 150.75,
  "currency": "CUP",
  "method": "enzona_wallet",
  "merchant_op_id": "123456789123"
}
```

## 4. Procesamiento de Respuesta en Backend

### En `PaymentService.crearPago()` después de llamar a EnZona:

#### Extracción de Datos de la Respuesta:
```typescript
// Extraer transaction_uuid
const enzonaTransactionId = respuesta.transaction_uuid ?? null;

// Extraer URL de redirect de los links
const redirectLink = respuesta.links?.find(
  (l) => l.rel === 'confirm' || l.method === 'REDIRECT',
);
const redirectUrl = redirectLink?.href ?? null;

// Crear registro de pago en base de datos
const pagoNuevo = this.paymentRepo.create({
  orderId: dto.orderId,
  userId: dto.user_id ?? null,
  amount: dto.amount,
  currency: dto.currency || 'CUP',
  method: dto.method || null,
  status: 'pending', // Estado inicial
  idempotencyKey: dto.idempotencyKey || null,
  enzonaTransactionId, // ← DEL RESPUESTA DE ENZONA
  redirectUrl,        // ← DEL RESPUESTA DE ENZONA (links[rel=redirect] o [method=REDIRECT])
  qrCode: null,       // Solo para metodo enzona_qr
  metadata: payload as unknown as Record<string, unknown>,
} as Partial<Payment>);
```

#### Registro en Odoo:
Crea un `payment.transaction` con:
```json
{
  "amount": 150.75,
  "currency_id": <id_resuelto_de_CUP>,
  "state": "pending",
  "provider_id": <id_del_provider_enzona>,
  "partner_id": <id_del_cliente_o_default>,
  "payment_method_id": <id_del_metodo_enzona_wallet>,
  "reference": "order_123"
}
```

#### Publicación de Evento Inicial:
```typescript
await this.outbox.guardar('payment.created', {
  paymentId: <id_autogenerado>,
  transactionId: enzonaTransactionId, // tz_abc123_def456
  payload: { /* datos originales del DTO */ }
});
```

#### Respuesta al Frontend:
```json
{
  "paymentId": 456,
  "enzonaTransactionId": "tz_abc123_def456",
  "redirectUrl": "https://pay.enzona.cu/tz_abc123_def456",
  "qrCode": null,
  "status": "pending"
}
```

## 5. Flujo de Completación del Pago (Webhook de EnZona)

Cuando el usuario completa el pago en la pasarela de EnZona, EnZona envía un webhook al backend.

### Endpoint: `POST /payments/webhook`
### Controlador: `AppController.webhook()`

#### Webhook que Envía EnZona (Formato Snake_Case):
```http
POST /payments/webhook
Headers:
  X-Signature: sha256=<hmac_sha256_del_payload_con_consumer_secret>
Content-Type: application/json

{
  "transaction_id": "tz_abc123_def456",
  "status": "completed",
  "order_id": 123,
  "amount": 150.75,
  "currency": "CUP",
  "method": "enzona_wallet",
  "completed_at": "2026-10-05T10:35:22.000Z",
  "items": [
    {"productId": 456, "quantity": 2},
    {"productId": 789, "quantity": 1}
  ]
}
```

#### Proceso en el Backend:

**1. Mapeo a DTO (camelCase):**
```typescript
export function mapEnzonaWebhookToDto(raw: Record<string, unknown>): WebhookPagoDto {
  const dto = new WebhookPagoDto();
  dto.transactionId = String(raw.transaction_id ?? ''); // "tz_abc123_def456"
  dto.status = raw.status != null ? String(raw.status) : undefined; // "completed"
  dto.orderId = raw.order_id != null ? Number(raw.order_id) : undefined; // 123
  dto.amount = raw.amount != null ? Number(raw.amount) : undefined; // 150.75
  // items se mapean de forma similar
  return dto;
}
```

**2. Validación de Firma HMAC (CRÍTICA):**
```typescript
// En PaymentService.procesarWebhook()
const valido = await this.cb.validarFirmaEnzona(
  JSON.stringify(dto), // payload exacto que llegó
  signature           // header X-Signature
);

// En CircuitBreakerService.validarFirmaEnzona()
validarFirma(rawBody: string, signature: string): boolean {
  const hmac = crypto.createHmac('sha256', this.consumerSecret);
  hmac.update(rawBody);
  const digest = hmac.digest('hex');
  const sig = signature.replace(/^sha256=/i, ''); // Elimina prefijo si existe
  return crypto.timingSafeEqual(
    Buffer.from(digest),
    Buffer.from(sig)
  );
}
```

**3. Doble Verificación con EnZona (Para Evitar Fraude):**
Antes de marcar como completado, el backend hace:
- **GET** `/payment/v1.0.0/payments/{transactionId}` → verifica `status_code`:
  - `1111` (aceptado) → pago completado
  - `1116` (confirmado: cliente pagó en web de EnZona) → procede al POST /complete
  - `1112` (fallido) → pago fallido
  - `1113` (pendiente: creado, cliente aún no pagó) → queda `pending`; no se marca completed aunque el webhook lo diga
  - `1120/1121` (procesando) → reintentar después (loop)
  - `5001/900900/4065` → pendiente, rechequear cada hora
- **POST** `/payment/v1.0.0/payments/{transactionId}/complete` (solo si el estado era 1116) → finaliza el pago
- **Al crear** (`POST /payment/v1.0.0/payments`) EnZona responde `status_code 1113` (Pendiente) como caso normal: pago creado y esperando al cliente en la web de redirección. Si responde `1112`, el backend publica `payment.failed` y no redirige al cliente.

> **IMPORTANTE:** El endpoint PUT `/confirm/{id}` fue removido por indicación del soporte técnico de EnZona. El flujo correcto para web stores es: crear → redirigir → GET (para confirmar) → POST /complete (para finalizar). EnZona no espera un PUT /confirm del cliente.

**4. Actualización de Estado en Base deDatos:**
Si todo es válido, actualiza el pago:
```sql
UPDATE payment 
SET status = 'completed', 
    webhookReceivedAt = NOW(),
    metadata = JSONB_SET(metadata, '{webhookRaw}', '<payload_webhook>')
WHERE id = <paymentId> 
  AND status NOT IN ('completed', 'failed', 'refunded'); -- Protección contra race condition
```

**5. Actualización en Odoo:**
Actualiza el `payment.transaction`:
```json
{
  "state": "done"  // mapeado de 'completed'
}
```

**6. Publicación de Evento Final (CRÍTICO PARA INVENTARIO):**
```typescript
if (params.status === 'completed') {
  await this.outbox.guardar('payment.completed', {
    orderId: 123,
    status: 'completed',
    transactionId: "tz_abc123_def456",
    items: [ // ← ESTO ES LO QUE USA inventory-service
      {"productId": 456, "quantity": 2},
      {"productId": 789, "quantity": 1}
    ]
  });
} else if (params.status === 'failed') {
  await this.outbox.guardar('payment.failed', {
    orderId: 123,
    status: 'failed',
    transactionId: "tz_abc123_def456",
    reason: "Pago reportado como fallido por la pasarela"
  });
}
```

## 6. Flujo en Modo Mock (ENZONA_MOCK=true)

Cuando se usa modo mock para testing:

### 1. Creación de Pago:
- Usa `EnzonaMockService.crearPago()`
- Genera `transaction_id`: `tz_mock_<timestamp>_<random>`
- Devuelve `redirect_url` que apunta a: `/api/v1/payments/mock-complete?transaction_id=<id>&order_id=<id>`

### 2. Simulación de Completación:
El frontend (o tester) llama a:
```
GET /payments/mock-complete?transaction_id=tz_mock_123&order_id=123
```

### 3. Procesamiento del Mock Complete:
- Llama a `procesarWebhook()` con:
  ```json
  {
    "transactionId": "tz_mock_123",
    "status": "completed", 
    "orderId": 123
  }
  ```
- Firma mock aceptada siempre
- Procesa igual que webhook real (doble verificación, actualización BD, evento outbox)

## 7. Qué Recibe el inventory-service (Para Deducir Stock)

El inventory-service se suscribe al stream de Redis de eventos de outbox y procesa:

### Evento: `payment.completed`
```json
{
  "orderId": 123,
  "status": "completed",
  "transactionId": "tz_abc123_def456",
  "items": [
    {"productId": 456, "quantity": 2},
    {"productId": 789, "quantity": 1}
  ]
}
```

### Evento: `payment.failed` (Libera stock reservado)
```json
{
  "orderId": 123,
  "status": "failed", 
  "transactionId": "tz_abc123_def456",
  "reason": "Pago reportado como fallido por la pasarela"
}
```

## 8. Variables de Entorno Críticas para EnZona

Verificar que estas estén configuradas correctamente:

### Para Autenticación (Una de las dos opciones):
```
# Opción 1 (Nueva - Recomendada):
CONSUMER_KEY=tu_consumer_key_aqui
CONSUMER_SECRET=tu_consumer_secret_aqui

# Opción 2 (Legacy - Todavía funciona):
ENZONA_USERNAME=tu_usuario_legacy
ENZONA_PASSWORD=tu_password_legacy
```

### Para Identificación del Comercio:
```
ENZONA_MERCHANT_UUID=tu_uuid_de_comerciante
```

### URLs y Configuración:
```
ENZONA_BASE_URL=https://api.enzona.net (o https://apisandbox.enzona.net para testing)
ENZONA_PAYMENT_PATH=/payment/v1.0.0/payments
ENZONA_QR_PATH=/qr/v1.0.0/qr/merchant
ENZONA_REJECT_UNAUTHORIZED=true (false solo para testing con certificados auto-firmados)
```

### Modo Mock:
```
ENZONA_MOCK=true (para testing sin credenciales reales)
ENZONA_MOCK=false (para producción - requiere credenciales reales)
```

## 9. Puntos de Fallo Comunes y Cómo Verificarlos

### Error 4082 "Formato incorrecto":
- **Causa:** merchant_op_id no tiene exactamente 12 dígitos
- **Verificar:** En logs del backend buscar "Error al crear pago EnZona — code: 4082"
- **Solución:** Asegurar que `toEnzonaPayload()` genere 12 dígitos exactamente

### Error de Autenticación 401:
- **Causa:** Credenciales incorrectas o faltantes
- **Verificar:** Logs de "Error al obtener token EnZona"
- **Solución:** Verificar CONSUMER_KEY/CONSUMER_SECRET o ENZONA_USERNAME/ENZONA_PASSWORD

### Webhook No Procesado:
- **Causa:** Firma HMAC inválida
- **Verificar:** Logs de "Firma HMAC de webhook EnZona no válida"
- **Solucionar:** Verificar que el consumer secret usado para validar coincida con el que usó EnZona para firmar

### Stock No Se Deduce:
- **Causa:** No se publicó evento `payment.completed` o inventory-service no lo procesó
- **Verificar:** 
  1. En backend: buscar log "Pago {transactionId} con estado completed procesado"
  2. En outbox: verificar que se guardó evento con status='completed'
  3. En inventory-service: verificar que recibió y procesó el evento

### Pago Queda en Pending:
- **Causa:** Webhook no llegó o falló validación
- **Verificar:**
  1. En EnZona Dashboard: verificar que el pago muestra como "Completed"
  2. En backend: verificar que no hay errores de firma en logs
  3. Verificar conectividad: backend debe ser accesible desde internet para recibir webhooks de EnZona

## 10. Cómo Probar que Tu Lado Está Correcto

Para demostrar que desde tu aplicación el código es correcto:

### Paso 1: Verificar Logs de Creación de Pago
Busca en los logs del payment-service:
```
Mock crearPago: txId=tz_mock_1704051234_abc123, orderId=123, monto=150.75
```
O para modo real:
```
Creando pago EnZona en: https://api.enzona.net/payment/v1.0.0/payments
Payload enviado a EnZona: {<payload_exacto_enviado>}
```

### Paso 2: Verificar que el Payload Tenga Todos los Requisitos de EnZona
- `merchant_op_id` exactamente 12 dígitos
- Todos los montos como strings con 2 decimales
- `amount.details.shipping`, `tax`, `discount`, `tip` todos ≥ "0.01"
- `items` con `name`, `description`, `quantity`, `price` (string), `tax` (string)
- No caracteres `#` o `-` en `description` o `item.name`

### Paso 3: Simular Webhook Correctamente
Envía un webhook de prueba con:
```json
{
  "transaction_id": "<transactionId_de_la_respuesta>",
  "status": "completed",
  "order_id": <orderId_original>,
  "amount": <monto_original>,
  "items": [<items_original>]
}
```
Y firma válida generada con:
```bash
echo -n '{"transaction_id":"tz_abc123","status":"completed",...}' | openssl dgst -sha256 -hmac "<consumer_secret>"
```

### Paso 4: Verificar Publicación de Evento Correcto
Busca en logs:
```
Pago tz_abc123_def456 con estado completed procesado
```
Y verifica que se publicó:
```
Guardando evento en outbox: payment.completed con {orderId: 123, transactionId: "tz_abc123_def456", items: [...]}
```

Con esta documentación, puedes rastrear exactamente qué datos se envían y reciben en cada paso y demostrar que desde tu aplicación el manejo de los pagos con EnZona es correcto. Si los pagos no llegan al banco, el problema está en:
1. La configuración de EnZona (credenciales, cuenta de comercio vinculada a banco incorrecta)
2. El webhook no está llegando desde EnZona a tu backend (problemas de red, firewall, URL incorrecta en EnZona dashboard)
3. El webhook llega pero falla validación de firma (consumer secret incorrecto)
4. El webhook pasa validación pero EnZona no marcó el pago como realmente completado en su sistema (verificar en dashboard de EnZona)