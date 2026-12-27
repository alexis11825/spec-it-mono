# Problemas comunes de clientes: soporte técnico y reclamaciones

Catálogo referencial de los problemas por los que un cliente de una tienda
online contacta con soporte o presenta una reclamación, ordenados según el
recorrido completo de la compra: registro, catálogo, carrito y checkout, pago,
pedido, envío, postventa, facturación, notificaciones, seguridad y atención.

Es el complemento **orientado al cliente** de
[PROBLEMAS_COMUNES.md](./PROBLEMAS_COMUNES.md), que parte del síntoma técnico
interno. Aquí se parte de lo que dice el cliente y se indica qué hacer en
primera línea, cuándo escalar y a qué caso técnico equivale.

La mayoría de las entradas sirven para cualquier plataforma de e-commerce; las
notas **«En este proyecto»** están contrastadas con el código y la operación de
esta plataforma (Angular + NestJS, EnZona/Transfermóvil, Odoo, PostgreSQL,
Redis Streams).

---

## 0. Cómo usar este documento

### 0.1 Datos mínimos que pedir siempre

Antes de diagnosticar, pedir al cliente (sin insistir en datos sensibles):

- **Número de pedido** (si lo tiene) o, en su defecto, email con el que compró.
- **Fecha y hora aproximadas** del incidente (con zona horaria si es posible).
- **Importe y moneda** que se muestra/descontó.
- **Método de pago** (EnZona wallet, QR, Transfermóvil, transferencia…) y
  **referencia/ID de transacción** de la pasarela o del comprobante (nunca
  datos completos de tarjeta, CVV, PIN ni códigos OTP).
- **Captura de pantalla** y **mensaje de error literal**.
- **Dispositivo, navegador y versión** (y si ocurre en la app o solo en la web).

### 0.2 Triaje rápido

| Situación | Prioridad | Quién responde |
|---|---|---|
| La tienda no carga o falla para muchos clientes | Crítica (incidente) | Operación + desarrollo |
| Afecta a dinero (doble cobro, cobrado sin pedido, fraude) | Alta | Pagos + soporte, con conciliación |
| Bloquea la compra de un cliente concreto | Media-alta | Primera línea; escalar si no se resuelve en la sesión |
| Molestia o consulta sin bloqueo | Normal | Primera línea |
| Solicitud de datos personales o cuenta comprometida | Alta (cumplimiento/seguridad) | Privacidad/seguridad |

### 0.3 Reglas de seguridad en la conversación

- **Nunca pedir** contraseña, código MFA/OTP, CVV, PIN ni número completo de
  tarjeta.
- No prometer reembolsos, compensaciones ni plazos de la pasarela sin
  verificarlos antes.
- No revelar detalles técnicos internos (nombres de microservicios, errores de
  base de datos) al cliente; sí al ticket interno.
- No facilitar información de un pedido a quien no acredite ser su titular.
- Registrar cada gestión en el ticket: fecha, canal, acción y resultado.

### 0.4 Estructura de cada ficha

Cada problema sigue el mismo esquema:

**Lo que dice el cliente** → **Causas probables** (técnicas y operativas) →
**Qué hacer desde soporte** → **Cuándo escalar** → opcionalmente
**En este proyecto** (cómo se manifiesta en esta plataforma y dónde está
documentado).

---

## 1. Acceso, registro y cuenta

### 1.1 «Ese correo ya está registrado» y no recuerda haberse registrado

**Lo que dice el cliente:** al crear la cuenta el sistema dice que el correo ya
existe, pero él nunca compró o no lo recuerda.

**Causas probables:**
- Registro previo que no llegó a verificar el correo (cuenta creada pero inactiva).
- Compra anterior con ese correo (invitado o cuenta antigua).
- Otro correo parecido (alias, mayúsculas, punto de más) o error de tipeo.
- Migración de usuarios con datos incompletos.

**Qué hacer desde soporte:**
1. Buscar al usuario por el correo exacto y normalizado (minúsculas, sin
   espacios).
2. Si existe una cuenta sin verificar, reenviar la verificación o guiar al
   restablecimiento de contraseña.
3. No crear una cuenta duplicada ni cambiar el correo de una cuenta existente
   sin verificar la titularidad.
4. Si el correo pertenece a otra persona, explicar que no se puede revelar ni
   fusionar cuentas.

**Cuándo escalar:** disputa de titularidad, sospecha de suplantación o cuentas
duplicadas que hay que consolidar.

**En este proyecto:** el registro crea el usuario con `activo: false` y
`emailVerificado: false`; queda pendiente hasta abrir el enlace
`/auth/verify-email?token=…`. El login rechaza usuarios sin verificar y la
verificación expira por token.

### 1.2 No llega el correo de verificación de la cuenta

**Lo que dice el cliente:** se registró pero no recibe el correo para activar la
cuenta (y no puede iniciar sesión).

**Causas probables:**
- Correo en spam, promociones o filtros corporativos.
- Dirección mal escrita.
- Envío SMTP fallido o cola de notificaciones atascada.
- Dominio sin SPF/DKIM/DMARC correctos, marcado como spam por el proveedor.
- Enlace caducado por tardar demasiado.

**Qué hacer desde soporte:**
1. Confirmar carácter a carácter la dirección de correo.
2. Reenviar la verificación y pedir que revise spam/promociones.
3. Si hay alerta de fallo masivo de envíos, no pedir al cliente que repita
   indefinidamente: notificar a operación.
4. Explicar que, si el correo es incorrecto, debe corregirse antes de verificar.

**Cuándo escalar:** falla para varios registros en el mismo intervalo (posible
incidencia del proveedor de correo o de la cola de notificaciones).

**En este proyecto:** el correo se envía desde `notification-service`
(proveedor `smtp` o `gmail-api` según `SMTP_PROVIDER`); un SMTP caído bloquea
la verificación de todos los registros.

### 1.3 No puede iniciar sesión aunque la contraseña es correcta

**Lo que dice el cliente:** pone su usuario y contraseña correctos, pero el
sistema no entra o da un error genérico.

**Causas probables:**
- Correo sin verificar o cuenta inactiva.
- Contraseña antigua guardada en el navegador.
- Bloqueo por intentos fallidos.
- MFA pendiente o no completado.
- Sesión/cookie caducada o almacenamiento del navegador corrupto.
- Error del servicio de autenticación o del gateway (si afecta a todos).

**Qué hacer desde soporte:**
1. Pedir el mensaje de error literal.
2. Verificar que el correo está verificado y la cuenta activa.
3. Probar en ventana privada/otro navegador y restablecer la contraseña.
4. Si el cliente es administrador, recordar que el acceso exige MFA.

**Cuándo escalar:** falla para todos los usuarios, o hay indicios de caída del
servicio de autenticación.

**En este proyecto:** el login valida `emailVerificado`; para el rol `admin`
además exige `mfaEnabled`. Existen las vistas `/auth`, `/auth/verify`,
`/auth/forgot-password`, `/auth/reset-password` y `/auth/mfa-verify`.

### 1.4 Olvidó su contraseña y el enlace de recuperación no funciona

**Lo que dice el cliente:** solicitó recuperar la contraseña pero el enlace no
abre, da error o ya no vale.

**Causas probables:**
- Enlace de un solo uso ya consumido o caducado.
- El cliente de correo corta la URL al final de la línea.
- Reenvío posterior invalida el enlace anterior.
- Correo mal escrito o rebotado.

**Qué hacer desde soporte:**
1. Pedir que solicite un nuevo enlace y lo copie completo; indicar que caduca y
   que solo sirve una vez.
2. Si persiste, comprobar que el email coincide con la cuenta y que la cuenta
   está activa.
3. Si hay que restablecer manualmente, verificar identidad y dejar constancia
   en el ticket; después pedir cambio de contraseña al cliente.

**Cuándo escalar:** muchas solicitudes desde la misma cuenta/IP (posible abuso)
o fallo generalizado del envío.

### 1.5 No llega el código MFA o perdió el dispositivo

**Lo que dice el cliente:** le pide un código de verificación en dos pasos y no
lo recibe, o cambió de teléfono y no puede generarlo.

**Causas probables:**
- Código caducado o reenviado demasiadas veces.
- Reloj del dispositivo desincronizado (TOTP).
- Cambio de teléfono sin códigos de respaldo.
- Correo de MFA filtrado como spam.

**Qué hacer desde soporte:**
1. Reenviar el código si está permitido y comprobar spam.
2. En TOTP, pedir ajustar la hora automática y verificar con códigos de
   respaldo.
3. Si no hay acceso y la cuenta es de cliente, aplicar el procedimiento de
   recuperación con verificación de identidad.
4. Nunca desactivar MFA por chat sin acreditar al titular.

**Cuándo escalar:** cuentas de administrador (siempre) y cualquier caso con
señales de cuenta comprometida.

**En este proyecto:** la MFA es obligatoria para administradores; la vista de
verificación está en `/auth/mfa-verify`.

### 1.6 Cuenta bloqueada o «demasiados intentos»

**Lo que dice el cliente:** tras varios intentos fallidos ya no puede acceder,
incluso con la contraseña correcta.

**Causas probables:**
- Bloqueo automático por intentos fallidos.
- Ataque de fuerza bruta contra su correo.
- Contraseña guardada antigua en el navegador.

**Qué hacer desde soporte:**
1. Confirmar titularidad y si los intentos fueron suyos.
2. Pedir restablecimiento de contraseña (desbloquea de forma segura).
3. Si hay accesos o intentos ajenos, revisar actividad reciente y recomendar
   contraseña única + MFA.

**Cuándo escalar:** ataques dirigidos o varios clientes bloqueados a la vez →
seguridad.

### 1.7 «Compré pero mi cuenta no tiene pedidos»

**Lo que dice el cliente:** inició sesión y en «Mis pedidos» no aparece la
compra que hizo.

**Causas probables:**
- Compró con otro correo/cuenta distinta.
- La cuenta se creó después de la compra.
- El pedido no llegó a crearse o se quedó en borrador.
- Error de carga puntual de la lista.

**Qué hacer desde soporte:**
1. Buscar la orden por email, fecha aproximada, importe y/o referencia de pago.
2. Si existe pero pertenece a otra cuenta, no revelar datos: pedir al cliente
   que acceda con el correo correcto o verificar titularidad antes de nada.
3. Si el pedido existe y está asociado a su cuenta, refrescar y comprobar la
   carga de la lista; si no carga, escalar.
4. Si no existe ninguna orden y hubo cobro, tratar como pago sin pedido (4.2).

**Cuándo escalar:** pedido asignado a otro usuario (posible fraude) o cobros sin
pedido.

**En este proyecto:** `/orders` y `/orders/:id` exigen sesión y solo muestran
los pedidos del usuario; la creación de la orden guarda `user_id` obligatorio.

---

## 2. Catálogo, búsqueda y precios

### 2.1 Un producto no aparece o desapareció de la tienda

**Lo que dice el cliente:** busca un artículo que antes veía y ya no está en la
web.

**Causas probables:**
- Producto oculto o desactivado (no está a la venta al público).
- Sin stock disponible (se filtra del catálogo o marca agotado).
- Fuera de temporada o retirado por el negocio.
- Caché del navegador o error de carga del listado.
- Búsqueda por un nombre ligeramente distinto.

**Qué hacer desde soporte:**
1. Buscar por nombre y referencia/SKU; confirmar si está activo y con stock.
2. Si está oculto por error o por descuadre de stock, escalar a producto.
3. Ofrecer alternativas reales; no confirmar que «llegará» sin dato del equipo
   de producto.

**Cuándo escalar:** producto activo que no se muestra, o varios clientes
preguntando por el mismo artículo.

**En este proyecto:** el catálogo público filtra `activo: true`; un producto
oculto no se encuentra en la parte pública pero el panel admin sí puede
reactivarlo.

### 2.2 «Disponible» en la web pero «agotado» al pagar o tras el pago

**Lo que dice el cliente:** el artículo figuraba como disponible, pero al
confirmar ya está agotado (o otro cliente se lo llevó).

**Causas probables:**
- Desincronización entre el stock local y el ERP (Odoo).
- Dos clientes comprando la última unidad a la vez.
- Reserva expirada o stock liberado tras un fallo de pago.
- Sincronización de stock fallida o pendiente en la cola.

**Qué hacer desde soporte:**
1. Confirmar artículo, cantidad y estado real del pedido.
2. Si el pedido quedó afectado, ofrecer reposición, sustitución o reembolso del
   artículo según política.
3. Registrar la incidencia para que inventario revise el descuadre.
4. No modificar el pedido para quitar el artículo sin acuerdo explícito del
   cliente.

**Cuándo escalar:** varios productos/clientes afectados o diferencias
sistemáticas con el ERP.

**En este proyecto:** el stock se sincroniza con Odoo y las reservas se liberan
cuando el pago falla; el descuadre se diagnostica con el
[Runbook de stock descuadrado](./RUNBOOK_STOCK_DESCUADRADO.md).

### 2.3 El precio mostrado no coincide con el cobrado

**Lo que dice el cliente:** en la web veía un precio y en la pasarela/recibo se
cobró otro.

**Causas probables:**
- Cambio de precio entre la visualización y la confirmación.
- Moneda distinta (CUP/MLC/USD) o tipo de cambio aplicado por la pasarela.
- Envío, impuestos o descuento no visibles en el precio de la ficha.
- Cupón no aplicado o aplicado con una base distinta.
- Página en caché con un precio antiguo.

**Qué hacer desde soporte:**
1. Pedir captura del precio visto y compararlo con el desglose de la orden
   (subtotal, descuento, envío, total, moneda).
2. Explicar el desglose con claridad; confirmar el importe real del pago.
3. Si hubo un error de precio de la tienda, no decidir de improviso: escalar
   para decisión comercial (respetar el precio o compensar).

**Cuándo escalar:** error de precio que afecte a varios clientes o permita
comprar por debajo del coste.

### 2.4 Imágenes que no cargan o ficha de producto incompleta

**Lo que dice el cliente:** el producto no tiene fotos, se ven rotas o falta
información (talla, peso, ingredientes, compatibilidad).

**Causas probables:**
- URL de imagen rota o movida.
- Producto sin imágenes cargadas tras una importación o edición.
- Error de renderizado o de carga de datos en el frontend.
- Bloqueo de contenido en el navegador (adblock, redes).

**Qué hacer desde soporte:**
1. Pedir captura, dispositivo/navegador y URL del producto.
2. Comprobar si ocurre en todos los productos o solo en uno (indica contenido o
   frontend).
3. Escalar al equipo de catálogo si faltan datos reales del producto.

**En este proyecto:** hay un precedente conocido de imágenes ausentes y botón
de «añadir al carrito» inoperativo en catálogo (ver skill
`catalog_ui_debugging`).

### 2.5 La búsqueda o los filtros no devuelven lo esperado

**Lo que dice el cliente:** busca un producto que sabe que existe y la búsqueda
no lo encuentra, o los filtros dan resultados raros.

**Causas probables:**
- Diferencias de tildes, mayúsculas o sinónimos en el buscador.
- Filtros activos de precio/categoría que excluyen el producto.
- Paginación o resultados no cargados.
- Producto sin atributos completos que el filtro necesita.

**Qué hacer desde soporte:**
1. Reproducir con el término exacto, sin filtros y sin restricciones de precio.
2. Confirmar categoría y disponibilidad.
3. Registrar el término de búsqueda que falla y escalarlo a producto si es
   habitual.

### 2.6 Valoraciones: no se publica la suya o aparece una ofensiva

**Lo que dice el cliente:** escribió una opinión y no la ve, o ve comentarios
ofensivos en un producto.

**Causas probables:**
- Moderación pendiente o rechazo por política.
- Compra no verificada.
- Error al guardar o caché.
- Spam o insultos publicados antes de moderar.

**Qué hacer desde soporte:**
1. Explicar las reglas de moderación y el estado de su reseña.
2. Ocultar el contenido ofensivo según política y registrar el caso.
3. No eliminar reseñas negativas legítimas para «mejorar» la imagen del
   producto.

### 2.7 Los favoritos o la lista de deseos no se guardan

**Lo que dice el cliente:** guardó productos en favoritos y al volver (o en otro
dispositivo) no están.

**Causas probables:**
- Se guarda solo en el dispositivo/sesión y no en la cuenta.
- Cierre de sesión o limpieza del almacenamiento del navegador.
- Error de la API de favoritos.

**Qué hacer desde soporte:**
1. Confirmar si estaba con sesión iniciada, si cambió de dispositivo y si limpió
   datos del navegador.
2. Si falla con sesión iniciada, pedir navegador/dispositivo y escalar.

---

## 3. Carrito y checkout

### 3.1 No puede añadir productos al carrito (el botón no responde)

**Lo que dice el cliente:** pulsa «añadir al carrito» y no pasa nada.

**Causas probables:**
- Script bloqueado (adblock/extensión), caché de una versión anterior.
- Error de JavaScript/hidratación de la página.
- Producto agotado pero el botón no refleja el estado.
- Sesión expirada o almacenamiento local corrupto.
- Fallo puntual del frontend/API.

**Qué hacer desde soporte:**
1. Pedir recarga forzada, ventana privada, limpiar datos del sitio o probar otro
   navegador/dispositivo.
2. Comprobar si ocurre en un solo producto (stock) o en todos (frontend).
3. Si ocurre en todos y para varios clientes, escalar de inmediato.

**En este proyecto:** ya hubo un caso de botón «Añadir al carrito» inoperante e
imágenes ausentes en catálogo (ver skill `catalog_debugging_procedure`).

### 3.2 El carrito se vacía o cambia al iniciar sesión o cambiar de dispositivo

**Lo que dice el cliente:** había llenado el carrito, inició sesión (o entró
desde el móvil) y el carrito apareció vacío o distinto.

**Causas probables:**
- El carrito anónimo no se fusiona con el de la cuenta al autenticar.
- Cierre de sesión, limpieza de almacenamiento o caducidad.
- Dos pestañas o dispositivos con estados distintos.

**Qué hacer desde soporte:**
1. Preguntar si inició sesión a mitad de la compra o si cambió de dispositivo.
2. Pedir que vuelva a añadir los artículos; ofrecer ayuda con el enlace de cada
   producto.
3. Registrar el caso: si es sistemático al iniciar sesión, es un fallo a
   escalar (pérdida de conversión).

### 3.3 El cupón o el descuento no se aplica

**Lo que dice el cliente:** introduce su cupón y el precio no baja o el sistema
dice que no es válido.

**Causas probables:**
- Cupón caducado, inactivo o sin usos disponibles.
- Importe mínimo no alcanzado o productos no elegibles.
- Cupón de un solo uso ya consumido.
- Error de mayúsculas/espacios al escribirlo.
- Envío gratis ligado a un umbral que no se cumple.

**Qué hacer desde soporte:**
1. Validar el código y sus condiciones (vigencia, usos, mínimo, categorías).
2. Comprobar si ya consta aplicado en alguna orden.
3. Explicar la condición que no se cumple; si el cupón debería aplicar y no lo
   hace, escalar a promociones.

**En este proyecto:** los cupones viven en `order-service` con control de usos;
se validan con `GET /coupons/validate` y se aplican con `POST /coupons/apply`.

### 3.4 No le deja continuar o no aparece su método de envío/localidad

**Lo que dice el cliente:** en el checkout no encuentra su provincia, su pueblo
o su punto de recogida, o el siguiente paso está bloqueado.

**Causas probables:**
- Campos obligatorios incompletos o con formato inválido.
- Provincia/localidad sin cobertura o inactiva.
- Punto de recogida cerrado/inactivo.
- Sesión expirada o dirección mal formada.

**Qué hacer desde soporte:**
1. Repasar los campos obligatorios (dirección, teléfono, municipio/localidad).
2. Confirmar cobertura; ofrecer punto de recogida o provincia alternativa.
3. Si la zona no está configurada, registrar la petición para negocio.

**En este proyecto:** el checkout admite envío a domicilio o recogida en punto;
la cobertura se gestiona por provincia y por localidad (pueblo) con tarifa
propia; los puntos de recogida se listan solo si están activos.

### 3.5 Error al confirmar el pedido («error del servidor» o pantalla congelada)

**Lo que dice el cliente:** tras pagar o al pulsar confirmar, la web da un error
y no sabe si su pedido existe.

**Causas probables:**
- Timeout de red o respuesta 500 de un servicio (pedidos, inventario, pagos).
- Microservicio caído o reiniciándose.
- Stock o precio que cambió durante el checkout.
- Doble envío o conflicto de versión.

**Qué hacer desde soporte:**
1. **Primero comprobar si la orden se creó**: buscar por email, importe y fecha
   en «Mis pedidos»/panel, nunca mandar comprar otra vez a ciegas.
2. Si la orden existe, continuar el flujo desde su estado actual (pago o
   confirmación).
3. Si no existe, pedir hora exacta, captura y si se cobró; escalar con esos
   datos.

**Cuándo escalar:** afecta a varios clientes o se repite en pocos minutos.

**En este proyecto:** un 500 en una ruta proxied del gateway suele ser un
microservicio caído (ver PROBLEMAS_COMUNES.md 1.1). La creación de orden es
idempotente: un reintento con la misma clave no duplica el pedido.

### 3.6 Pedido duplicado (doble clic o reintento)

**Lo que dice el cliente:** le aparecen dos pedidos iguales y le preocupa pagar
dos veces.

**Causas probables:**
- Doble clic o doble pestaña al confirmar.
- Reintento tras un timeout donde la orden sí se había creado.
- Botón no deshabilitado durante el proceso.

**Qué hacer desde soporte:**
1. Localizar las órdenes duplicadas y ver cuál tiene pago asociado.
2. Cancelar la sobrante y verificar que libera su reserva de stock.
3. Si ambas tienen cobro efectivo, tratarlo como doble cobro (4.3).

**En este proyecto:** la creación de orden usa clave de idempotencia
(`X-Idempotency-Key`) con índice único parcial, y los pagos tienen un único
pago vivo por orden.

### 3.7 Se le exige crear cuenta y antes podía comprar sin registrarse

**Lo que dice el cliente:** «antes compraba sin registro y ahora me obligan».

**Causas probables:**
- Cambio de política o nueva versión del checkout.
- Cupón o dirección guardada que requiere cuenta.
- Había una sesión que expiró y parecía invitado.

**Qué hacer desde soporte:**
1. Explicar el requisito con claridad y acompañar en el registro/verificación.
2. No crear cuentas duplicadas si ya existe una con ese correo (ver 1.1).
3. Reportar la fricción a producto si varios clientes lo comentan.

**En este proyecto:** el checkout está protegido por sesión: el cliente debe
tener cuenta con correo verificado antes de comprar.

### 3.8 El coste de envío es inesperado o no se actualiza al cambiar la dirección

**Lo que dice el cliente:** le cobran un envío distinto al que vio, o cambió la
dirección y el importe siguió igual.

**Causas probables:**
- Tarifa distinta por localidad/pueblo.
- Envío gratis por umbral que no se alcanza (o que deja de aplicar).
- El importe no se recalculó al cambiar de provincia.
- Artículos excluidos del envío gratuito.

**Qué hacer desde soporte:**
1. Comparar el desglose de la orden con la tarifa que corresponde.
2. Explicar la regla aplicada (localidad, umbral, recogida).
3. Si se cobró de más por un error de configuración, emitir reembolso parcial.

**En este proyecto:** las zonas de envío distinguen provincia y localidad/
municipio con tarifa propia; el checkout recalcula al seleccionar localidad y
soporta envío gratis y recogida en punto.

---

## 4. Pagos

### 4.1 El pago fue rechazado o no se completó

**Lo que dice el cliente:** intentó pagar y la pasarela le rechazó la operación
o la página dio un error.

**Causas probables:**
- Saldo/fondos insuficientes o medio de pago bloqueado.
- Límite de la pasarela o datos incorrectos.
- Timeout o error puntual de la pasarela.
- Intento abandonado o método no habilitado para su cuenta.

**Qué hacer desde soporte:**
1. Pedir el mensaje literal de la pasarela y el método usado.
2. Pedir que compruebe saldo/límites y reintente o use otro método.
3. No afirmar que «no se cobró» sin comprobar el estado en la pasarela: buscar
   el pago asociado a la orden.

**Cuándo escalar:** rechazos masivos o de todos los métodos (posible caída de
la pasarela).

### 4.2 Pagó y el pedido no aparece o sigue «pendiente de pago»

**Lo que dice el cliente:** el dinero salió de su cuenta pero el pedido sigue
pendiente o no existe.

**Causas probables:**
- Webhook de confirmación perdido, rechazado o con URL no pública.
- Pago confirmado en la pasarela pero aún sin conciliar.
- El pedido se marcó como fallido tras agotar el tiempo de espera.
- El pago se hizo pero la orden no se creó (pago huérfano).

**Qué hacer desde soporte:**
1. Tratarlo como prioridad alta. Pedir comprobante con **referencia de
   transacción**, fecha/hora, importe, moneda y método.
2. Localizar el pago y la orden por esa referencia o por importe/fecha.
3. Decir al cliente **que no vuelva a pagar** mientras se verifica.
4. Si la pasarela confirma el cobro, escalar para reactivar/conciliar la orden.

**Cuándo escalar:** siempre que el dinero haya salido y el sistema no lo
reconozca; afecta a pagos y operación.

**En este proyecto:** el webhook perdido y la conciliación están cubiertos por
el [Runbook de pago sin confirmar](./RUNBOOK_PAGO_SIN_CONFIRMAR.md) y
`yarn conciliacion:enzona`; un pago pendiente sin webhook puede marcarse como
fallido tras la ventana de 60 minutos, y la orden se puede reactivar con
`POST /orders/:id/reactivate` (verificación/completado del pago en
`/payments/order/:orderId/reactivate/verify` y `/complete`).

### 4.3 Doble cobro (dos cargos al cliente)

**Lo que dice el cliente:** aparece dos veces el cargo en su banco/billetera.

**Causas probables:**
- Doble clic, recarga o reenvío del pago con nuevas claves de idempotencia.
- Reintento manual tras un error sin comprobar el pago anterior.
- Reintento de la pasarela o dos métodos usados a la vez.
- Dos pedidos duplicados pagados.

**Qué hacer desde soporte:**
1. Pedir referencias e importes de ambos cargos y fecha/hora.
2. Comprobar en la pasarela cuáles son efectivos y cuál está anulado/retenido.
3. Si son dos cobros reales, iniciar reembolso del duplicado y documentar el
   número de reembolso.
4. Si existe retención bancaria (no cobro real), explicar el plazo de
   liberación de la entidad.

**Cuándo escalar:** siempre a pagos; si hay varios clientes afectados, incidente
crítico.

**En este proyecto:** el flujo de pago usa clave estable por orden
(`pay_order_<orderId>_<centavos>`), reutiliza el pago vivo y tiene índice único
parcial; los reembolsos se ejecutan con `POST /payments/:id/refund` (y
`/refund/manual` cuando requieren revisión).

### 4.4 La redirección a la pasarela falla o vuelve a la tienda sin confirmar

**Lo que dice el cliente:** al pagar, la página se queda en blanco, no le lleva
a ningún sitio o vuelve a la tienda sin decirle si pagó.

**Causas probables:**
- Bloqueo de redirecciones/popups o extensiones del navegador.
- Pasarela caída o en mantenimiento.
- URL de retorno mal configurada.
- El pago sí se completó pero la confirmación aún no ha llegado.

**Qué hacer desde soporte:**
1. Comprobar primero el estado real del pago antes de pedir otro intento.
2. Pedir probar otro navegador/ventana privada o desactivar bloqueadores.
3. Explicar que la confirmación puede tardar unos minutos si la pasarela la
   está procesando.

**En este proyecto:** las páginas `/checkout/success` y `/checkout/cancel`
consultan el estado del pago; el callback de la pasarela se lee de forma
defensiva.

### 4.5 El QR no escanea, caduca o el importe no coincide

**Lo que dice el cliente:** intenta pagar con QR y la app no lo lee, dice que
caducó o el importe no es el suyo.

**Causas probables:**
- Brillo/zoom insuficientes o captura borrosa.
- QR dinámico caducado por tardar demasiado.
- QR estático con importe tecleado mal por el cliente.
- Pago por QR estático todavía sin asignar a la orden.

**Qué hacer desde soporte:**
1. Pedir aumentar brillo/zoom o reintentar con el QR nuevo; si es estático,
   confirmar el importe exacto y los datos del comercio que aparecen en la app.
2. Pedir referencia/ID de transacción y comprobante de pago.
3. Si es un QR estático recibido, pasarlo a operación para asignarlo a la
   orden.

**En este proyecto:** el QR estático del comercio está modelado en
`static-qr-payment` (ADR-003); su asignación es manual en el panel
(`POST /payments/qr/statico/:id/asignar`, con listado de `pendientes` y
`recientes`).

### 4.6 Pagó por transferencia o Transfermóvil y no se confirma

**Lo que dice el cliente:** pagó por transferencia o Transfermóvil y su pedido
sigue «pendiente de verificación».

**Causas probables:**
- Pago manual a la espera de que un operador compruebe el movimiento.
- Comprobante no enviado o referencia que no coincide con el importe.
- Cola de verificación atascada o fuera de horario.

**Qué hacer desde soporte:**
1. Pedir comprobante legible: fecha/hora, importe, remitente, referencia y
   últimos dígitos si los hay.
2. Cuadrar con el movimiento real y registrar la verificación o el motivo del
   rechazo.
3. Avisar al cliente del resultado y del siguiente paso (confirmar pedido o
   pedir nuevo pago).

**En este proyecto:** los pagos por transferencia/Transfermóvil quedan en
`pending_verification` y la orden puede reflejar el mismo estado; el pago
guarda `sender_phone`, `verification_reference`, `verified_by` y `verified_at`.

### 4.7 Le cobraron en otra moneda o un importe distinto

**Lo que dice el cliente:** el importe final no coincide con lo que vio, o la
moneda es distinta.

**Causas probables:**
- Moneda del comercio distinta a la de la pasarela con conversión.
- Envío, descuento o impuestos que el cliente no vio en la ficha.
- Redondeo o tasa de cambio aplicada en el momento del pago.
- Descuento aplicado después de generar el pago.

**Qué hacer desde soporte:**
1. Comparar importe de la orden, del pago y del comprobante; identificar la
   moneda de cada uno.
2. Explicar la conversión/tasa o el componente que faltaba.
3. Si la diferencia perjudica al cliente por un error de la tienda, reembolso
   parcial.

**En este proyecto:** órdenes y pagos almacenan importe y moneda (`CUP`, `MLC`,
`USD`); product-service mantiene las tasas de cambio.

### 4.8 La pasarela está caída o en mantenimiento

**Lo que dice el cliente:** ningún pago funciona, o los pagos fallan desde hace
un rato.

**Causas probables:**
- Caída o mantenimiento del proveedor de pagos.
- Circuit breaker abierto por errores en cadena.
- Credenciales/token de la pasarela caducados o revocados.

**Qué hacer desde soporte:**
1. Comprobar alcance: ¿todos los métodos o uno? ¿todos los clientes o uno?
2. Publicar aviso y ofrecer métodos alternativos habilitados.
3. Guardar los pedidos pendientes de pago y evitar que el cliente repita el
   cobro; informar cuando se restablezca.

**Cuándo escalar:** siempre a operación/desarrollo; si hay dinero en vuelo,
ponerlo en seguimiento de conciliación.

**En este proyecto:** la integración con EnZona pasa por un SDK con circuit
breaker y renovación de token; un error 401/900901 se resuelve revocando el
token antes de reintentar.

### 4.9 El reembolso solicitado no llega

**Lo que dice el cliente:** le prometieron un reembolso y su dinero no aparece.

**Causas probables:**
- Reembolso aprobado pero no ejecutado.
- Plazo propio de la pasarela o del banco.
- Reembolso manual pendiente de operación.
- Se envió a un método ya no válido (tarjeta caducada, cuenta cerrada).
- Importe reembolsado distinto al esperado.

**Qué hacer desde soporte:**
1. Pedir número/fecha de reembolso o de la solicitud y el importe esperado.
2. Confirmar si se ejecutó y por qué canal vuelve (normalmente el método
   original).
3. Informar el plazo del medio de pago; si ya venció, escalar a pagos con toda
   la información.

**En este proyecto:** el reembolso se registra sobre el pago (`refunded`); la
orden queda en `refunded`. Confirmar siempre si fue automático (pasarela) o
manual antes de dar plazo.

---

## 5. Pedido, confirmación y seguimiento

### 5.1 No recibe el correo de confirmación del pedido

**Lo que dice el cliente:** compró pero no tiene el correo de confirmación.

**Causas probables:**
- El pedido no llegó a crearse o aún no está pagado.
- Correo mal escrito o distinto al de la cuenta.
- Correo en spam o rebotado.
- Cola de notificaciones atascada o SMTP caído.
- El cliente desactivó las notificaciones por email.

**Qué hacer desde soporte:**
1. Comprobar si la orden existe y a qué email está asociada.
2. Corregir el email si procede y reenviar la confirmación.
3. Indicar que el pedido también se consulta en «Mis pedidos» con sesión
   iniciada.

**En este proyecto:** `notification-service` envía correos de pago confirmado,
envío y entrega; si no hay email destinatario o el usuario tiene las
notificaciones desactivadas, no se envía y queda registrado el motivo.

### 5.2 El pedido lleva mucho tiempo «pendiente» o «pendiente de verificación»

**Lo que dice el cliente:** su pedido no cambia de estado desde hace horas o
días.

**Causas probables:**
- Pago no confirmado o pendiente de verificación manual.
- Webhook perdido o mensaje en cola/DLQ.
- Worker de eventos parado.
- Orden atascada por un error en la saga.

**Qué hacer desde soporte:**
1. Informar del estado real y del siguiente paso (no prometer tiempos que no se
   controlan).
2. Si el cliente ya pagó, marcar prioridad alta y pasar a conciliación o
   verificación.
3. No cancelar ni pedir otro pago sin comprobar antes.

**En este proyecto:** estados de orden `draft → confirmed → pending_verification
→ paid → shipped → delivered`, más `cancelled` y `refunded`; ver
[Runbook de orden atascada](./RUNBOOK_ORDEN_ATASCADA.md).

### 5.3 Está pagado pero no pasa a «enviado»

**Lo que dice el cliente:** ya le confirmaron el pago pero el pedido no avanza a
preparación/envío.

**Causas probables:**
- El evento de pago no propagó al pedido (outbox/cola/DLQ).
- Reserva de stock fallida.
- Aún no lo ha marcado logística para envío.
- Error en el servicio de pedidos o inventario.

**Qué hacer desde soporte:**
1. Verificar que el pago está confirmado y que la orden figura como pagada.
2. Si ambas cosas están bien, consultar con logística el estado de preparación.
3. Si no están sincronizadas, escalar con número de pedido y fecha de pago.

**En este proyecto:** el flujo asíncrono usa outbox + Redis Streams con DLQ;
las alertas `OutboxStalled`, `OutboxBacklog` y `OutboxDeadLettered` detectan el
atasco. El envío se marca con `POST /orders/:id/ship` indicando transportista y
seguimiento.

### 5.4 El cliente quiere cancelar el pedido

**Lo que dice el cliente:** quiere anular el pedido antes de que le llegue.

**Causas probables:** arrepentimiento, error en dirección/artículos, demora,
pedido duplicado, encontró mejor precio.

**Qué hacer desde soporte:**
1. Comprobar el estado real antes de responder.
2. Si aún no está pagado ni enviado: cancelar y confirmar la liberación de la
   reserva.
3. Si está pagado pero no enviado: cancelar y tramitar reembolso.
4. Si ya está enviado: no se puede cancelar; explicar la vía de devolución.

**En este proyecto:** `POST /orders/:id/cancel` está auditado; si la orden estaba
pagada debe acompañarse del reembolso en pagos. Una orden cancelada que reciba
un pago tardío se puede reactivar solo si está en un estado reactivable
(`cancelled`, `pending`, `pending_verification`, `confirmed`).

### 5.5 Quiere cambiar la dirección, el teléfono o añadir un artículo tras pagar

**Lo que dice el cliente:** se equivocó en la dirección o quiere sumar un
producto.

**Causas probables:** error al escribir, cambio de planes, dirección de
entrega distinta.

**Qué hacer desde soporte:**
1. Si el pedido aún no ha salido, trasladar el cambio a logística y dejarlo
   anotado; confirmar por escrito al cliente.
2. Si ya salió, informar que no se garantiza y gestionar con el transportista
   si es posible.
3. Añadir artículos a un pedido pagado normalmente no se hace: crear un pedido
   nuevo; no alterar importes sin ajustar el pago.

**Cuándo escalar:** cambio de provincia/localidad en un envío (puede cambiar el
coste) o modificación sobre un pedido ya en preparación.

### 5.6 No encuentra su pedido o el enlace de seguimiento no funciona

**Lo que dice el cliente:** el enlace de rastreo da error, no encuentra su
pedido o no sabe dónde está.

**Causas probables:**
- Otro correo/cuenta; pedido aún no confirmado.
- Aún no se ha generado guía de envío o no hay URL del transportista.
- Enlace caducado o copiado mal.
- Pedido sin marcar como enviado.

**Qué hacer desde soporte:**
1. Localizar la orden y dar su número y estado actual.
2. Facilitar transportista, número de guía y URL si existen; si no hay guía,
   consultar con logística.
3. No inventar datos de seguimiento.

**En este proyecto:** la orden guarda `trackingNumber`, `trackingUrl`,
`carrier`, `shippedAt` y `deliveredAt`; el seguimiento público está en
`/tracking/:codigo` y la orden se puede descargar en PDF con
`GET /orders/:id/pdf`.

---

## 6. Envíos y entregas

### 6.1 El pedido lleva retraso

**Lo que dice el cliente:** le dijeron X días y aún no le ha llegado.

**Causas probables:**
- Retraso en preparación o saturación del transportista.
- Dirección incompleta o zona remota.
- Festivo, incidencia logística o paquete extraviado.
- El pedido no salió porque estaba pendiente de pago/verificación.

**Qué hacer desde soporte:**
1. Revisar estado, fecha de envío, transportista y último evento de rastreo.
2. Dar un plazo realista y fecha de revisión; si no hay movimiento, abrir
   incidencia con logística.
3. Si el retraso es imputable a la tienda, aplicar la política de compensación.

### 6.2 Figura «entregado» pero el cliente no lo recibió

**Lo que dice el cliente:** el seguimiento dice entregado pero él no tiene el
paquete.

**Causas probables:**
- Entrega a vecino/portería/familiar o en punto acordado.
- Dirección incorrecta o incompleta.
- Error de escaneo del transportista o estado marcado por error.
- Posible sustracción o fraude.

**Qué hacer desde soporte:**
1. Pedir comprobante/eventos de entrega al transportista y confirmar dirección y
   teléfono con el cliente.
2. Abrir investigación; mientras tanto, no acusar al cliente ni cerrar el caso.
3. Según resultado: reenvío o reembolso conforme a política.

**Cuándo escalar:** siempre a logística; si se repite el patrón, fraude.

### 6.3 Faltan artículos o llegó un producto equivocado

**Lo que dice el cliente:** el paquete está incompleto o no trae lo que pidió.

**Causas probables:**
- Error de preparación/etiquetado.
- Stock agotado en preparación sin aviso.
- Pedido dividido en varios paquetes.
- Producto sustituido sin consentimiento.

**Qué hacer desde soporte:**
1. Pedir foto del paquete, etiqueta y contenido, y confirmar los artículos del
   pedido.
2. Ofrecer completar el envío, cambiar el artículo o reembolsar la parte
   correspondiente según preferencia y política.
3. Registrar la incidencia de preparación para que se corrija.

### 6.4 Dirección incorrecta o incompleta y el pedido vuelve al almacén

**Lo que dice el cliente:** puso mal su dirección y el pedido no le llegó.

**Causas probables:**
- Error del cliente al escribir o falta de datos (portal, municipio, teléfono).
- Localidad no cubierta o dirección no normalizada.

**Qué hacer desde soporte:**
1. Confirmar si el paquete está aún en reparto o ya volvió.
2. Si se puede reenviar, indicar coste y plazo antes de hacerlo.
3. Si no se puede, gestionar devolución/reembolso y orientar para corregir la
   dirección en próximos pedidos.

### 6.5 No entregan en su zona o no hay punto de recogida cerca

**Lo que dice el cliente:** no le aparece su provincia/pueblo ni opciones de
entrega.

**Causas probables:**
- Zona o localidad sin tarifa configurada o inactiva.
- Punto de recogida cerrado.
- Restricción del transportista para esa zona.

**Qué hacer desde soporte:**
1. Verificar cobertura real; ofrecer recogida o dirección alternativa.
2. Si no hay cobertura, registrarlo como petición para el equipo comercial y
   avisar al cliente si se abre la zona.

**En este proyecto:** las zonas de envío y las localidades tienen estado
`activo`; igualmente los puntos de recogida.

### 6.6 La tarifa o el plazo anunciado no coincide (localidades/pueblos)

**Lo que dice el cliente:** le cobraron más envío del que vio, o le prometieron
un plazo distinto.

**Causas probables:**
- Tarifa específica de localidad distinta a la provincial.
- Envío gratis no aplicado o perdido al cambiar la dirección.
- Error de configuración de tarifas o recargo de zona.

**Qué hacer desde soporte:**
1. Comparar el desglose con la tarifa vigente y la regla de envío gratis.
2. Explicar la norma si es correcta; si se cobró de más por error, reembolso
   parcial.

**En este proyecto:** `shipping-zones` resuelve primero por localidad activa
(provincia + municipio) y si no existe, aplica la tarifa provincial.

---

## 7. Postventa, garantía y reclamaciones

### 7.1 El producto llegó dañado, defectuoso o no corresponde

**Lo que dice el cliente:** el artículo llegó roto, no funciona o no es lo que
compró.

**Causas probables:**
- Embalaje insuficiente o daño en transporte.
- Defecto de fabricación o mala calidad del proveedor.
- Error de preparación.
- Producto perecedero o con fecha defectuosa (en alimentación).

**Qué hacer desde soporte:**
1. Pedir fotos del producto, embalaje y etiqueta, y el número de pedido.
2. Ofrecer la solución de la política: reposición, cambio o reembolso (total o
   parcial), con plazos claros.
3. Registrar la incidencia para calidad/proveedor y comprobar si hay clientes
   con el mismo lote.

**Cuándo escalar:** defecto recurrente del mismo producto/proveedor o riesgo
sanitario en productos perecederos.

### 7.2 Quiere devolver un producto dentro de plazo

**Lo que dice el cliente:** quiere devolver lo que compró y que le devuelvan el
dinero.

**Causas probables:** desistimiento, expectativa incumplida, error de compra,
retraso.

**Qué hacer desde soporte:**
1. Confirmar si el producto es elegible (quedan excluidos, según normativa,
   perecederos, personalizados, precintados abiertos, higiénicos…).
2. Verificar el plazo aplicable y el estado del producto; informar quién paga
   la devolución y cómo se reembolsa.
3. Registrar la solicitud con número de seguimiento y dar fecha de revisión del
   reembolso.

**Nota legal:** los plazos varían por jurisdicción; en la UE el desistimiento
habitual es de 14 días naturales desde la recepción, pero confirmar siempre la
normativa aplicable antes de prometer un plazo.

**En este proyecto:** no hay un flujo automatizado de RMA documentado; la
devolución se gestiona por soporte y el reembolso se ejecuta en pagos
(`/payments/:id/refund` o `/refund/manual`), dejando la orden en `refunded`.

### 7.3 Envió la devolución y el reembolso no llega

**Lo que dice el cliente:** entregó o envió el producto y aún no tiene el dinero.

**Causas probables:**
- Recepción no registrada o pendiente de inspección.
- Reembolso no ejecutado o manual pendiente.
- Plazo del banco/pasarela.
- Método de pago original caducado o cerrado.

**Qué hacer desde soporte:**
1. Pedir justificante de envío/entrega y comprobar la recepción.
2. Si se recibió y cumple condiciones, confirmar que el reembolso se emitió y
   dar su referencia.
3. Si se emitió y pasó el plazo del medio, escalar a pagos (ver 4.9).

### 7.4 El reembolso parcial no coincide con lo esperado

**Lo que dice el cliente:** le devolvieron menos de lo que pagó y no entiende por
qué.

**Causas probables:**
- Gastos de envío o de devolución no reembolsables según política/normativa.
- Descuento o cupón repartido proporcionalmente entre artículos.
- Solo se reembolsa el artículo afectado, no todo el pedido.
- Error en el cálculo.

**Qué hacer desde soporte:**
1. Desglosar el cálculo línea a línea y explicar qué se devuelve y qué no.
2. Si hubo error, emitir el reembolso complementario y documentarlo.

### 7.5 El cliente anuncia reclamación formal o acude a consumo

**Lo que dice el cliente:** «voy a poner una reclamación / denunciarlo a
consumo / publicarlo en redes».

**Causas probables:**
- Caso sin resolver o sensación de trato injusto.
- Dinero o producto pendiente.
- Falta de respuesta previa.

**Qué hacer desde soporte:**
1. Escalar a coordinación de atención al cliente sin esperar a que el cliente
   insista.
2. Reunir el expediente completo: pedido, pagos, mensajes, fechas, acciones y
   ofertas hechas.
3. Responder por escrito con una propuesta concreta y plazo; no borrar ni
   alterar pruebas; no improvisar promesas.
4. Si llega requerimiento de una autoridad de consumo o legal, canalizarlo a
   legal/atención al cliente dentro del plazo indicado.

**Cuándo escalar:** siempre; si implica datos personales, al responsable de
privacidad; si hay difusión, a comunicación.

### 7.6 El cliente pide una compensación o indemnización

**Lo que dice el cliente:** además de la solución, pide dinero, un cupón o
indemnización por los perjuicios.

**Causas probables:** retraso, error de la tienda, mala experiencia.

**Qué hacer desde soporte:**
1. No prometer compensaciones por iniciativa propia.
2. Valorar la propuesta según la política comercial y pedir aprobación al
   responsable antes de ofrecerla.
3. Dejar constancia escrita de lo acordado y de quién lo aprobó.

---

## 8. Facturación y documentos

### 8.1 No recibe la factura o el comprobante de compra

**Lo que dice el cliente:** necesita la factura o el recibo y no le llega.

**Causas probables:**
- Correo en spam o dirección incorrecta.
- El documento no se ha generado.
- Error en la generación del PDF.
- Compra realizada sin cuenta o con otro correo.

**Qué hacer desde soporte:**
1. Localizar el pedido y comprobar si existe el documento.
2. Generarlo/descargarlo y enviarlo por un canal seguro o indicar cómo
   descargarlo desde «Mis pedidos».

**En este proyecto:** el PDF del pedido se sirve en `GET /orders/:id/pdf` y los
documentos se generan en `order-service` (`order-document`).

### 8.2 La factura tiene datos fiscales incorrectos

**Lo que dice el cliente:** su nombre, NIF o dirección fiscal no son los que
constan.

**Causas probables:** datos mal introducidos en el checkout, ausencia de campo
de facturación, error de mapeo en la generación.

**Qué hacer desde soporte:**
1. Pedir los datos correctos y verificar el titular.
2. Canalizar con administración/contabilidad la reemisión o corrección según
   corresponda; no modificar documentos ya declarados sin su indicación.

### 8.3 El importe facturado no coincide con lo pagado

**Lo que dice el cliente:** la factura refleja otro importe o moneda.

**Causas probables:** descuento, envío o impuestos mal desglosados; moneda;
reembolso parcial; error de redondeo; cargo duplicado.

**Qué hacer desde soporte:**
1. Reconciliar orden, pago y factura (subtotal, descuento, envío, total y
   moneda).
2. Corregir el documento si procede y explicar el desglose.
3. Si hay un cobro distinto, revisar con pagos (4.3, 4.7).

### 8.4 No puede descargar su factura o el enlace está roto

**Lo que dice el cliente:** intenta descargar la factura y sale un error o una
página en blanco.

**Causas probables:** sesión expirada, enlace copiado incompleto, PDF aún no
generado, error puntual del generador, acceso con cuenta distinta.

**Qué hacer desde soporte:**
1. Pedir iniciar sesión de nuevo y reintentar la descarga desde el pedido.
2. Si persiste, descargarlo internamente y enviarlo por canal seguro, y escalar
   el error del PDF.

**En este proyecto:** la descarga exige sesión y solo el titular puede acceder
a su pedido; a otro usuario no se le revela la existencia del recurso.

---

## 9. Notificaciones y comunicaciones

### 9.1 No llegan los correos de la tienda (de cualquier tipo)

**Lo que dice el cliente:** no recibe confirmaciones, avisos de envío ni
recuperación de contraseña.

**Causas probables:**
- Spam/filtros o dirección mal escrita.
- Configuración del remitente (SPF/DKIM/DMARC) que provoca rechazo.
- SMTP caído, credenciales vencidas o cola de envío atascada.
- Rebote del buzón por lleno/inexistente.
- El usuario tiene desactivadas las notificaciones por email.

**Qué hacer desde soporte:**
1. Confirmar la dirección exacta y que la cuenta la tiene verificada.
2. Revisar spam y reenviar si hay herramienta; si hay rebote, indicar el motivo.
3. Comprobar si falla para muchos clientes: si sí, escalar como incidente.

**En este proyecto:** el envío depende de `notification-service` (BullMQ,
proveedor `smtp`/`gmail-api`). Si no hay email o `notificacionesEmail` es
`false`, no se envía y queda registrado en el log. El gateway no expone una
bandeja `/notifications` al cliente: el canal efectivo es el correo.

### 9.2 Recibe notificaciones duplicadas o de un pedido que no es suyo

**Lo que dice el cliente:** le llegan correos repetidos, o sobre una compra que
no hizo.

**Causas probables:** reintentos de cola/eventos, suscripción duplicada, correo
compartido, error de plantilla, datos de otro cliente.

**Qué hacer desde soporte:**
1. Confirmar si el pedido es de su cuenta o de un familiar con el mismo correo.
2. Si los datos son de otro cliente, tratarlo como incidente de privacidad:
   no reenviar ni ampliar el dato y escalar de inmediato.
3. Si es duplicado propio, disculparse y registrar para revisar el consumidor.

### 9.3 Se dio de baja de comunicaciones comerciales y sigue recibiendo

**Lo que dice el cliente:** pidió no recibir publicidad y sigue recibiendo
correos.

**Causas probables:** baja no persistida, otra cuenta con el mismo email,
campaña en curso, lista separada de la transaccional.

**Qué hacer desde soporte:**
1. Comprobar y corregir la preferencia de comunicación comercial.
2. Explicar que los correos transaccionales (pedido, envío, seguridad) se siguen
   enviando porque son necesarios para el servicio.
3. Si la baja no se respeta, escalar a marketing/privacidad.

### 9.4 Los correos llegan en otro idioma, cortados o con formato roto

**Lo que dice el cliente:** el correo se ve mal, con caracteres raros o en otro
idioma.

**Causas probables:** detección de idioma incorrecta, plantilla con datos del
usuario sin escapar, caracteres especiales en nombre/dirección, cliente de
correo antiguo.

**Qué hacer desde soporte:**
1. Pedir captura y confirmar el correo donde se ve.
2. Registrar la incidencia de plantilla.
3. Si se ven datos de otra persona o HTML inyectado, escalar como seguridad.

---

## 10. Seguridad, privacidad y fraude

### 10.1 Cargo no reconocido en su cuenta/billetera

**Lo que dice el cliente:** le aparece un cobro de la tienda que no recuerda
haber hecho.

**Causas probables:** compra de un familiar, renovación o pedido antiguo,
nombre genérico del comercio en el extracto, doble cobro, tarjeta comprometida o
fraude real.

**Qué hacer desde soporte:**
1. Tratar con máxima seriedad y confidencialidad.
2. Identificar el pago por referencia/importe/fecha, **sin revelar datos de otra
   persona** si el pedido no pertenece al reclamante.
3. Si el pedido existe y aún no se ha enviado, valorar con pagos/operación la
   paralización del envío.
4. Si procede, iniciar reembolso/contracargo y registrar el caso.

**Cuándo escalar:** siempre a seguridad y pagos; si hay datos personales de
terceros expuestos, a privacidad.

### 10.2 La cuenta ha sido comprometida

**Lo que dice el cliente:** alguien entró en su cuenta, cambió datos o hizo
pedidos que no reconoce.

**Causas probables:** contraseña reutilizada/filtrada, phishing, malware en su
dispositivo, sesión abierta en un equipo ajeno, ausencia de MFA.

**Qué hacer desde soporte:**
1. Bloquear la cuenta y forzar cambio de contraseña; cerrar sesiones activas.
2. Revisar pedidos, direcciones y cambios recientes con el cliente.
3. Recomendar activar MFA y no reutilizar contraseñas.
4. Tratar los pedidos o cargos desconocidos como fraude (10.1).

**Cuándo escalar:** siempre a seguridad, documentando hora y acciones.

### 10.3 Mensaje sospechoso que suplanta a la tienda (phishing)

**Lo que dice el cliente:** recibió un correo/SMS/WhatsApp pidiendo su contraseña,
un código o datos de tarjeta en nombre de la tienda.

**Causas probables:** campaña de phishing, dominio parecido, uso indebido de la
marca.

**Qué hacer desde soporte:**
1. Confirmar que la tienda **nunca pide contraseña, OTP ni CVV** por esos
   canales.
2. Recomendar no pulsar enlaces ni responder y no facilitar datos.
3. Reportar el mensaje, remitente y dominio para bloqueo/difusión de aviso.

**Cuándo escalar:** seguridad/legal y proveedor de correo; si hay clientes
afectados, aviso masivo por canales oficiales.

### 10.4 Solicitud de acceso, corrección o eliminación de datos personales

**Lo que dice el cliente:** quiere saber qué datos hay de él, corregirlos o que
se borren.

**Causas probables:** ejercicio de derechos de privacidad (GDPR, LOPD o
normativa local), preocupación por privacidad.

**Qué hacer desde soporte:**
1. Pedir la solicitud por el canal habilitado y verificar identidad.
2. Registrarla y canalizarla al responsable de privacidad/legal.
3. Informar del plazo legal de respuesta; no borrar datos con obligaciones
   fiscales/legales pendientes sin su revisión.

**Cuándo escalar:** siempre a privacidad; si se incumple el plazo, incidente de
cumplimiento.

### 10.5 Bloqueo o actividad extraña en la cuenta

**Lo que dice el cliente:** le llegan avisos de intentos de acceso que no
reconoce.

**Causas probables:** bots/fuerza bruta, contraseña débil, correo filtrado.

**Qué hacer desde soporte:**
1. Verificar identidad y recomendar cambio de contraseña + MFA.
2. Revisar si hay logins o pedidos ajenos.
3. No desbloquear por chat sin verificación previa.

---

## 11. Plataforma, rendimiento y dispositivos

### 11.1 La tienda no carga o va muy lenta

**Lo que dice el cliente:** «la página no abre» o «tarda muchísimo».

**Causas probables:** caída de backend/gateway, base de datos lenta, pico de
tráfico, despliegue defectuoso, CDN/hosting, Redis o pasarela caídos.

**Qué hacer desde soporte:**
1. Comprobar alcance desde distintos dispositivos/redes y con la monitorización.
2. Si es general, activar comunicación de incidente y dar aviso en los canales
   oficiales.
3. Registrar hora de inicio y síntomas para el informe.

**Cuándo escalar:** inmediato a operación/desarrollo; posible incidente crítico.

**En este proyecto:** el monitoreo está en `OBSERVABILIDAD.md` y los umbrales en
`SLO.md`; las alertas de Prometheus/Alertmanager avisan de saturación o caída.

### 11.2 Error 500, 404 o 403 en una página concreta

**Lo que dice el cliente:** una página da error y no puede continuar.

**Causas probables:** recurso inexistente, falta de permisos/sesión, error de un
microservicio, despliegue parcial, URL mala, caché.

**Qué hacer desde soporte:**
1. Pedir URL exacta, hora y captura; confirmar si le pasa solo a él.
2. Distinguir «no existe» (404) de «no tienes permiso» (403); pedir iniciar
   sesión si corresponde.
3. Escalar al técnico con URL y hora si el error es 500.

**En este proyecto:** un 500 en rutas proxied del gateway suele indicar
microservicio caído (ver PROBLEMAS_COMUNES.md 1.1).

### 11.3 Página en blanco o fallos después de una actualización

**Lo que dice el cliente:** la web se queda en blanco o se rompe desde ayer.

**Causas probables:** mezcla de versiones antiguas en caché (service worker o
caché del navegador), error de despliegue, extensión del navegador, error de
renderizado SSR.

**Qué hacer desde soporte:**
1. Pedir recarga forzada, borrar datos del sitio o probar en ventana privada.
2. Si afecta a muchos clientes tras un despliegue, escalar de urgencia para
   revertir.

### 11.4 No funciona en el móvil o en un navegador antiguo

**Lo que dice el cliente:** en el ordenador sí va, en el móvil no (o al revés).

**Causas probables:** navegador/WebView antiguo, tamaño de pantalla, bloqueo de
scripts, autocompletado o teclado, problema de SSR/hidratación.

**Qué hacer desde soporte:**
1. Pedir dispositivo, navegador y versión; probar otra vía.
2. Ofrecer alternativa (otro navegador/dispositivo o canal telefónico) para
   completar la compra.
3. Registrar el navegador no soportado para compatibilidad.

### 11.5 La sesión se cierra sola durante la compra

**Lo que dice el cliente:** le pide iniciar sesión de nuevo a mitad del checkout
o pierde la sesión sin tocar nada.

**Causas probables:** caducidad del token, refresh token inválido/revocado,
cambio de contraseña, bloqueo de cookies, uso en otro dispositivo, despliegue
que invalida sesiones.

**Qué hacer desde soporte:**
1. Pedir volver a iniciar sesión y comprobar que el carrito/pedido sigue ahí;
   si no, ayudar a recuperar el estado.
2. Si ocurre a menudo para muchos clientes, escalar (duración de tokens/refresh
   o problemas de almacenamiento).
3. Recordar que, si la orden ya se creó, no debe pagarla dos veces.

**En este proyecto:** la autenticación usa JWT (acceso + refresh) con
interceptores en el frontend; ante expiración, comprobar idempotencia antes de
reintentar la confirmación.

---

## 12. Atención al cliente y proceso de reclamación

### 12.1 El cliente lleva tiempo sin respuesta

**Lo que dice el cliente:** escribió hace días y nadie le contesta.

**Causas probables:** cola saturada, ticket sin asignar, respuesta que cayó en
spam, escalado perdido, cierre automático.

**Qué hacer desde soporte:**
1. Localizar el ticket y el historial; disculparse y dar un plazo concreto.
2. Asignar responsable y marcar seguimiento para no volver a dejarlo caer.
3. Si supera el SLA, escalar a supervisión y, si procede, compensar la espera
   según política.

### 12.2 Reclamación pública en redes, reseñas o foros

**Lo que dice el cliente:** publica la queja en redes sociales o amenaza con
hacerlo.

**Causas probables:** mala experiencia no resuelta, búsqueda de atención
rápida.

**Qué hacer desde soporte:**
1. Responder en público solo con educación y petición de contacto privado, sin
   datos personales.
2. Resolver por privado; documentar todo.
3. No discutir ni borrar reseñas legítimas.

**Cuándo escalar:** si hay difusión relevante, datos sensibles o riesgo de
crisis de reputación → comunicación/legal.

### 12.3 El cliente pide hablar con un supervisor o no acepta la solución

**Lo que dice el cliente:** «quiero hablar con un humano», «esto no me vale».

**Causas probables:** frustración, desconfianza, expectativa no cumplida.

**Qué hacer desde soporte:**
1. No negar el escalado si lo pide; pasar con un resumen ordenado del caso.
2. Mantener la política con empatía y explicar el motivo; ofrecer la mejor
   alternativa permitida.
3. Registrar la decisión final y quién la aprobó.

### 12.4 Incidente que afecta a muchos clientes a la vez

**Lo que dice el cliente:** decenas de personas reportan lo mismo (cargos
masivos, correos repetidos, pedidos duplicados, caída).

**Causas probables:** despliegue defectuoso, fallo de la pasarela, error de cola
o envío masivo, caída de componente.

**Qué hacer desde soporte:**
1. Detener respuestas individuales repetitivas y activar el protocolo de
   incidente: aviso en la web/redes, macro de respuesta y priorización de la
   cola por impacto.
2. Informar a operación/desarrollo con hora, alcance y síntomas.
3. Si hay dinero o datos personales implicados, informar a dirección y
   legal/privacidad.

**En este proyecto:** severidades SEV1–SEV4 y escalado en
[INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md); los incidentes que tocan dinero
o stock real se tratan como SEV1/SEV2.

---

## 13. Plantilla de primera respuesta

```
Asunto: Re: [nº de pedido] — [motivo breve]

Hola [nombre]:

Gracias por escribirnos y disculpa la molestia.

He revisado tu caso: [resumen en una frase de lo que entendemos, sin tecnicismos].
[Siguiente paso concreto: qué vamos a hacer, quién y en cuánto tiempo].
[Qué necesitamos de ti, si hace falta: datos que falten, comprobante, captura].

Te mantendremos informado por este mismo hilo. Referencia de tu caso:
[TICKET].

Un saludo,
[nombre], Atención al Cliente
```

**No enviar nunca:** contraseña temporal en claro por canal inseguro, datos de
tarjeta, información de otro pedido/cliente, promesas de reembolso sin
confirmar, ni explicaciones técnicas internas.

---

## 14. Tabla de equivalencia: cliente → caso técnico

| Síntoma del cliente | Caso técnico relacionado |
|---|---|
| «Pagó y no aparece el pedido / sigue pendiente» | [PROBLEMAS_COMUNES.md](./PROBLEMAS_COMUNES.md) §2.4, [RUNBOOK_PAGO_SIN_CONFIRMAR.md](./RUNBOOK_PAGO_SIN_CONFIRMAR.md) |
| «Me cobraron dos veces» | PROBLEMAS_COMUNES.md §2.3 (idempotencia, índice único, pago vivo) |
| «El pago dio error 401 / la pasarela falla» | PROBLEMAS_COMUNES.md §2.1 (token EnZona 401 900901) |
| «El producto no aparece / desapareció» | PROBLEMAS_COMUNES.md §3.6 (producto oculto, filtro `activo`) |
| «Sin stock tras estar disponible» | PROBLEMAS_COMUNES.md §3.1–3.3 (sync Odoo, `inventory_quantity`, reservas) |
| «El pedido no avanza» | [RUNBOOK_ORDEN_ATASCADA.md](./RUNBOOK_ORDEN_ATASCADA.md), PROBLEMAS_COMUNES.md §5.1–5.2 |
| «Toda la tienda da error 500» | PROBLEMAS_COMUNES.md §1.1 (microservicio caído en rutas proxied) |
| «No carga la página / parte de la web» | PROBLEMAS_COMUNES.md §6.1–6.4 (frontend/SSR, imágenes y botones) |
| «El botón añadir al carrito no responde» | PROBLEMAS_COMUNES.md §6.4 (skills `catalog_ui_debugging`) |
| «No descarga la factura / el PDF» | Sin entrada técnica específica: comprobar sesión del titular y `GET /orders/:id/pdf` |
| «No llegan los correos» | PROBLEMAS_COMUNES.md §10.1–10.2 (alertas/operación) y §5.1–5.2 (outbox/DLQ que originan los eventos) |
| «Me llegan notificaciones de otro pedido» | PROBLEMAS_COMUNES.md §5.1–5.2 (reintentos/DLQ) y §9 (seguridad y privacidad) |
| «Entraron en mi cuenta / cargo no reconocido» | PROBLEMAS_COMUNES.md §9.2–9.3 (MFA, PCI DSS) y §10.3 (clasificación de incidentes) |
| «La web está lenta o caída» | PROBLEMAS_COMUNES.md §10.1–10.3 (observabilidad, backups, incidentes) |

---

## Referencias cruzadas

| Documento | Relación |
|---|---|
| [PROBLEMAS_COMUNES.md](./PROBLEMAS_COMUNES.md) | Catálogo técnico interno (síntoma técnico → causa → solución) |
| [RUNBOOKS.md](./RUNBOOKS.md) | Índice de runbooks operativos |
| [RUNBOOK_ORDEN_ATASCADA.md](./RUNBOOK_ORDEN_ATASCADA.md) | Pedido estancado en un estado |
| [RUNBOOK_PAGO_SIN_CONFIRMAR.md](./RUNBOOK_PAGO_SIN_CONFIRMAR.md) | Cliente pagó y el sistema no lo refleja |
| [RUNBOOK_STOCK_DESCUADRADO.md](./RUNBOOK_STOCK_DESCUADRADO.md) | «Disponible» en web pero agotado / stock descuadrado |
| [RUNBOOK_DLQ_MENSAJES.md](./RUNBOOK_DLQ_MENSAJES.md) | Eventos atascados o en Dead Letter Queue |
| [CONCILIACION_ENZONA.md](./CONCILIACION_ENZONA.md) | Cuadre de pagos con la pasarela |
| [INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md) | Incidentes que afectan a muchos clientes (SEV1–SEV4) |
| [SECURITY.md](./SECURITY.md) | Seguridad, MFA, fraude y datos |
| [PCI-DSS-COMPLIANCE.md](./PCI-DSS-COMPLIANCE.md) | Manejo de datos de pago |
| [REINTENTOS_Y_DLQ.md](./REINTENTOS_Y_DLQ.md) | Reintentos y cola por flujo |
| [ADR-001](../decisiones/ADR-001-outbox-transaccional.md) | Outbox transaccional |
| [ADR-002](../decisiones/ADR-002-redis-streams-dlq.md) | Redis Streams + DLQ |
| [ADR-003](../decisiones/ADR-003-qr-estatico-enzona.md) | QR estático EnZona |
