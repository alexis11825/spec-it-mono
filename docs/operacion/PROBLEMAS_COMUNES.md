# Problemas comunes en proyectos de e-commerce con microservicios

Catálogo referencial de problemas típicos en una plataforma de e-commerce construida sobre microservicios (NestJS + API Gateway, Angular/SSR, PostgreSQL + TypeORM, Redis Streams/outbox, integración ERP con Odoo 18, pasarela de pagos EnZona, despliegue en Kubernetes). Cada entrada incluye síntomas, causas probables y soluciones. Cuando el problema ya ocurrió en este proyecto se añade un apartado **«En este proyecto»** con el caso real y enlaces a runbooks o ADR.

---

## 1. Comunicación entre servicios y API Gateway

### 1.1 Error 500 en rutas proxied del gateway

**Síntoma:** las peticiones que atraviesan el API Gateway devuelven 500 Internal Server Error.

**Causas probables:**
- El microservicio destino está caído o no ha terminado de arrancar.
- La URL del servicio está mal configurada (hostname incorrecto, puerto equivocado, `localhost` vs nombre de red).
- Variables de entorno faltantes (`NOTIFICATION_SERVICE_URL`, etc.).

**Soluciones:**
1. Verificar que el servicio responde directamente por su puerto antes de culpar al gateway.
2. Revisar las variables de entorno de URLs de servicios; en desarrollo deben apuntar a `localhost:<puerto>`.
3. Consultar los logs del gateway para distinguir entre timeout, ECONNREFUSED y errores de código.

**En este proyecto:** un 500 en rutas proxied es casi siempre un microservicio caído, no un fallo de código del gateway. La variable `NOTIFICATION_SERVICE_URL` faltó inicialmente y el proxy devolvía 500 en `/notifications`. Documentado en la memoria del proyecto: *«Un 500 en rutas proxied del gateway es un microservicio caído, no un fallo de código»*.

### 1.2 URLs duplicadas o mal formadas en clientes HTTP

**Síntoma:** llamadas que concatenan barras dobles (`//`) o repiten segmentos de ruta, resultando en 404 o 400.

**Causas probables:**
- La URL base termina en `/` y el path también empieza por `/`.
- Múltiples fuentes de configuración (`.env`, defaults, variables de sistema) sobrescribiéndose.

**Soluciones:**
- Normalizar URLs base sin barra final y paths con barra inicial.
- Centralizar la construcción de URLs en un solo servicio/cliente.

**En este proyecto:** el `PaymentService` llegó a tener URLs duplicadas que provocaban errores en los flujos de pago. Se corrigió estandarizando la construcción de endpoints. Ver skill `payment_service_endpoint_fix`.

### 1.3 UnknownDependenciesException en NestJS

**Síntoma:** al arrancar un módulo NestJS lanza `UnknownDependenciesException` indicando que no puede resolver una dependencia.

**Causas probables:**
- El módulo que provee el servicio no está importado en el módulo consumidor.
- El proveedor no está registrado en ningún módulo.
- Dependencias circulares no resueltas con `forwardRef()`.

**Soluciones:**
1. Rastrear el provider faltante hasta su módulo de origen.
2. Añadir ese módulo al array `imports` del módulo consumidor.
3. Si hay dependencia circular, usar `forwardRef(() => Modulo)` en ambos lados.

**En este proyecto:** documentado en la skill `nestjs-unknown-dependencies`. La traza del error indica exactamente qué token no se resolvió; basta seguirla hasta el módulo correcto.

---

## 2. Pagos y webhooks (EnZona)

### 2.1 Error 401 / fault 900901 al llamar a la API de EnZona

**Síntoma:** las peticiones a EnZona devuelven 401 con el código de fallo 900901 («Invalid Credentials»).

**Causas probables:**
- Token OAuth expirado o revocado.
- Header `X-Merchant-UUID` presente cuando la API no lo espera, provocando rechazo.
- No revocar el token viejo antes de solicitar uno nuevo al reintentar.

**Soluciones:**
1. Revocar el token actual (`POST /revoke`) antes de pedir uno nuevo y reintentar.
2. Eliminar headers no documentados como `X-Merchant-UUID` si provocan rechazo.
3. Implementar lógica de reintento con renovación automática de token.

**En este proyecto:** el commit `f6e917a` corrige `libs/enzona-sdk/src/enzona.service.ts`: ante un 401/900901 el SDK ahora revoca el token en EnZona antes de pedir otro y reintentar. Además, el header `X-Merchant-UUID` causaba 401 y fue retirado. Ver skills `enzona-sdk` y memoria `project_enzona_merchant_uuid_header_401`.

### 2.2 Ventana temporal del webhook rota por zona horaria

**Síntoma:** el webhook de confirmación de pago llega pero el sistema lo rechaza porque calcula que han pasado más de 60 minutos desde la creación de la orden.

**Causas probables:**
- La base de datos almacena timestamps en UTC pero Node.js los compara en hora local (o viceversa).
- `Date.now()` vs `new Date().getTime()` con offsets de zona horaria implícitos.

**Soluciones:**
- Almacenar y comparar siempre en UTC.
- Usar `toISOString()` o `toUTCString()` consistentemente.
- Validar la ventana temporal con aritmética de milisegundos sobre timestamps UTC.

**En este proyecto:** `validarVentanaTemporal()` en `payment-polling.service.ts` (línea 325) usa `now.getTime() - pago.createdAt.getTime()` con objetos `Date` que internamente son UTC, evitando el desfase. La constante `FAILED_TIMEOUT_MS = 60 * 60 * 1000` define la ventana de 60 minutos.

### 2.3 Pago duplicado (doble cobro al cliente)

**Síntoma:** el mismo checkout genera dos cobros en la pasarela de pago.

**Causas probables:**
- Doble clic en el botón de pagar sin deshabilitarlo.
- Recarga de página durante el flujo de redirección.
- Falta de clave de idempotencia o implementación deficiente.

**Soluciones:**
1. Exigir header `X-Idempotency-Key` en endpoints de creación de pagos.
2. Implementar lock distribuido atómico (`SET NX EX` en Redis) sobre la clave.
3. Restricción UNIQUE en base de datos sobre `idempotency_key`.
4. Guard por `order_id`: si la orden ya tiene un pago exitoso, rechazar nuevos intentos.
5. Deshabilitar el botón de pago en el frontend tras el primer clic.

**En este proyecto:** el interceptor de idempotencia lee `X-Idempotency-Key` y usa un lock Redis `SET NX EX`. La migración `1785930000000-AddOrderIdempotencyKey.ts` añade restricción única. Los specs e2e envían siempre este header. Documentado en memoria `project_payment_duplicate_risk`.

### 2.4 Pago cobrado sin confirmación en el backend

**Síntoma:** el dinero se descontó de la cuenta del cliente pero la orden sigue en estado `pending` o `confirmed`.

**Causas probables:**
- Webhook perdido (timeout de red, firewall, URL no pública).
- Webhook recibido pero rechazado por validación de firma o formato.
- Servicio de pagos caído cuando llegó el webhook.

**Soluciones:**
1. Implementar polling complementario al webhook (`GET /payments` periódico).
2. Registrar cada webhook entrante antes de procesarlo (outbox).
3. Conciliación programada contra la pasarela.

**En este proyecto:** existe el [Runbook de pago sin confirmar](./RUNBOOK_PAGO_SIN_CONFIRMAR.md) y el script `yarn conciliacion:enzona` ([CONCILIACION_ENZONA.md](./CONCILIACION_ENZONA.md)) que cuadra pagos entre EnZona y la base de datos. El `payment-polling.service.ts` hace polling activo con ventana configurable.

### 2.5 QR estático sin QRAPI

**Síntoma:** necesidad de ofrecer pago por QR sin contar con la API dinámica de generación de QR de la pasarela.

**Causas probables:** limitaciones del plan de integración o falta de aprobación para QRAPI.

**Soluciones:** generar un QR estático con los datos del comercio y asociar pagos por monto + ventana temporal.

**En este proyecto:** implementado según [ADR-003](../decisiones/ADR-003-qr-estatico-enzona.md). La entidad `static-qr-payment.entity.ts` modela esta asociación. Desactivado en entornos de despliegue por decisión posterior.

---

## 3. Sincronización de stock con Odoo

### 3.1 Deducción de stock sobre producto equivocado

**Síntoma:** tras un pago, Odoo descuenta unidades de un producto distinto al comprado.

**Causas probables:**
- Mapeo incorrecto entre el `product_id` interno y el ID de Odoo.
- IDs numéricos vs UUIDs enviados como identificadores de transacción.

**Soluciones:**
1. Mantener una tabla de correspondencia verificada entre IDs internos y IDs de Odoo.
2. Validar que los IDs de transacción sean del tipo esperado por Odoo (numéricos para JSON-RPC).

**En este proyecto:** documentado en la memoria `user_odoo_stock_issue` y en las skills `inventory_stock_deduction_debugging` e `inventory_stock_deduction_verification`. El script `verify-stock` permite comprobar la deducción correcta.

### 3.2 Error JSON-RPC por ID de transacción no numérico

**Síntoma:** Odoo devuelve error de JSON-RPC al recibir un UUID donde espera un entero.

**Causas probables:** enviar IDs internos (UUID) como `transaction_id` en lugar de los IDs numéricos de Odoo.

**Soluciones:** mapear siempre al ID numérico de Odoo antes de llamar a `create` o `write` vía JSON-RPC.

**En este proyecto:** corregido mediante la skill `inventory_odoo_error_fix`. Los flujos de inventario y pago ahora usan los IDs numéricos de Odoo.

### 3.3 Campo quantity vs inventory_quantity en Odoo 18

**Síntoma:** consultas de stock devuelven 0 o valores incorrectos.

**Causas probables:** en Odoo 18 el campo `quantity` de `stock.quant` no refleja el stock disponible real; debe usarse `inventory_quantity`.

**Soluciones:** cambiar todas las consultas de `stock.quant` para leer `inventory_quantity`.

**En este proyecto:** `odoo-sync.service.ts` línea 70-85 usa `inventory_quantity` explícitamente. Documentado en la skill `odoo_inventory_quantity_handling` y comentado en el código: *«Usa inventory_quantity (Odoo 18) para leer el stock real»*.

### 3.4 Error provider_id al crear registros en Odoo

**Síntoma:** Odoo rechaza la creación de `payment.transaction` o similares por `provider_id` inválido.

**Causas probables:** enviar un string o null donde Odoo espera un ID numérico de `payment.provider`.

**Soluciones:** resolver el ID consultando primero `payment.provider` con el dominio adecuado y usar ese entero.

**En este proyecto:** `payment.service.ts` línea 632 llama a `this.resolveOdooId('provider_id', 'payment.provider', 'ODOO_PROVIDER_ID', ...)` para obtener el ID correcto antes de insertar. Documentado en la skill `odoo_provider_id_error_fix`.

### 3.5 Reserva de stock no liberada al fallar el pago

**Síntoma:** productos quedan reservados indefinidamente si el pago falla o se abandona.

**Causas probables:** falta de compensación (saga rollback) tras fallo de pago.

**Soluciones:** implementar patrón saga con paso de compensación que libere la reserva si el pago no se confirma en la ventana definida.

**En este proyecto:** documentado en la skill `stock_reservation_payment_failure_handling` y en el [Runbook de orden atascada](./RUNBOOK_ORDEN_ATASCADA.md).

### 3.6 Producto oculto no editable (404)

**Síntoma:** intentar editar un producto desde el panel devuelve 404.

**Causas probables:** el endpoint de búsqueda filtra por `activo: true` y el producto fue ocultado previamente.

**Soluciones:** separar el filtro de visibilidad pública del filtro de gestión administrativa.

**En este proyecto:** `ProductService.obtenerPorId` filtraba por `activo:true`, impidiendo encontrar productos ocultos para edición. Corregido añadiendo contexto de administración.

---

## 4. Base de datos y migraciones (TypeORM / PostgreSQL)

### 4.1 .orUpdate() falla con «no hay restricción única o de exclusión que coincida»

**Síntoma:** TypeORM lanza error al ejecutar `.orUpdate()` (upsert) indicando que no encuentra restricción única.

**Causas probables:** la columna usada como conflicto target no tiene un constraint `UNIQUE` o `PRIMARY KEY` en la base de datos.

**Soluciones:** añadir una restricción `UNIQUE` a la columna de conflicto antes de usar `.orUpdate()`.

**En este proyecto:** documentado en la skill `typeorm_orupdate_unique_constraint`. El upsert se usa en `odoo-sync.service.ts` (línea 146) y `supplier-purchase-sync.service.ts` (línea 82).

### 4.2 @Column requiere type explícito en uniones de literales TypeScript

**Síntoma:** TypeORM infiere mal el tipo de columna cuando la propiedad es `'A' | 'B' | 'C'` y genera un schema incorrecto.

**Causas probables:** el reflector de tipos de TypeScript no puede inferir el tipo SQL de una unión de literales.

**Soluciones:** declarar `@Column({ type: 'varchar' })` explícitamente cuando la propiedad sea una unión de literales.

**En este proyecto:** documentado en la memoria `project_entity_literal_union_column_type`.

### 4.3 Ubicación de migraciones TypeORM

**Síntoma:** la CLI de TypeORM no encuentra las migraciones o ejecuta las equivocadas.

**Causas probables:** múltiples directorios de migraciones (uno por microservicio + uno global), configuración de `data-source.ts` apuntando a otro directorio.

**Soluciones:** verificar qué `DataSource` lee la CLI y mantener convenciones claras de ubicación.

**En este proyecto:** existen migraciones globales en `src/migrations/` y por servicio en `apps/ecommerce-enterprise/backend/services/*/src/migrations/`. La CLI de TypeORM solo lee las del `DataSource` configurado. Documentado en memoria `project_typeorm_migration_directory`.

### 4.4 UUID nulo o inválido en tablas outbox

**Síntoma:** error de inserción por UUID vacío o con formato incorrecto en tablas de mensajería.

**Causas probables:** generar UUIDs en aplicación con librerías incompatibles o no generarlos en absoluto.

**Soluciones:** delegar la generación de UUIDs a PostgreSQL con `DEFAULT gen_random_uuid()`.

**En este proyecto:** la migración `1785727280000-CreateOutboxAndEventoAuditoria.ts` establece `default: 'gen_random_uuid()'` para la columna `id`. Documentado en la skill `outbox_uuid_fix`.

### 4.5 Base de datos e2e vacía rompe tests

**Síntoma:** los specs e2e fallan asumiendo datos preexistentes (productos, inventario) que no están en la BD de pruebas.

**Causas probables:** la BD e2e se recrea limpia en CI y no se seedea antes de los tests.

**Soluciones:** escribir specs tolerantes a datos inexistentes o incluir un script de seed mínimo antes de la suite.

**En este proyecto:** documentado en memoria `project_e2e_bd_vacia_tolerancia`. Los specs de `backend-e2e` toleran inventario o producto inexistente. Existe `scripts/seed-smoke.ts` para el job smoke-e2e.

---

## 5. Arquitectura orientada a eventos (Outbox / Redis Streams / DLQ)

### 5.1 Mensajes acumulados en Dead Letter Queue

**Síntoma:** alertas de backlog en DLQ, mensajes que no se procesan tras varios reintentos.

**Causas probables:**
- Error persistente en el consumidor (bug, dato malformado).
- Servicio externo caído durante todos los reintentos.
- Schema del mensaje incompatible tras un deploy.

**Soluciones:**
1. Diagnosticar la causa raíz del fallo antes de reprocesar.
2. Usar `--dry-run` antes de reprocesar en bloque.
3. Registrar cada intervención con fecha y motivo.

**En este proyecto:** el [Runbook de DLQ](./RUNBOOK_DLQ_MENSAJES.md) detalla el procedimiento. La política de reintentos está en [REINTENTOS_Y_DLQ.md](./REINTENTOS_Y_DLQ.md). Arquitectura basada en [ADR-002](../decisiones/ADR-002-redis-streams-dlq.md) (Redis Streams con consumer groups).

### 5.2 Outbox no avanza (mensajes stalled)

**Síntoma:** mensajes en la tabla outbox que llevan horas sin publicarse.

**Causas probables:** proceso publicador caído, lock de Redis no liberado, error silencioso en el bucle de publicación.

**Soluciones:** verificar que el worker de outbox está corriendo, revisar locks, consultar alertas `OutboxStalled` y `OutboxBacklog`.

**En este proyecto:** arquitectura documentada en [ADR-001](../decisiones/ADR-001-outbox-transaccional.md). Las alertas Prometheus incluyen `OutboxDeadLettered`, `OutboxStalled` y `OutboxBacklog`.

---

## 6. Frontend y SSR (Angular)

### 6.1 Desajuste de versiones @angular/ssr y @angular/build

**Síntoma:** error de build o runtime mencionando `allowedHosts` no compatible.

**Causas probables:** `@angular/ssr` en una versión exige `@angular/build` en la misma versión exacta; un upgrade parcial rompe la compatibilidad.

**Soluciones:** actualizar ambos paquetes a la misma versión simultáneamente.

**En este proyecto:** `@angular/ssr` 20.3.17 requiere `@angular/build` 20.3.17. Documentado en memoria `project_ssr_allowed_hosts_version_mismatch`. Ambos están fijados en `package.json` línea 75.

### 6.2 .toPromise() deprecado en RxJS

**Síntoma:** warnings de deprecación o fallos de build estricto al usar `.toPromise()` sobre Observables.

**Causas probables:** RxJS 7+ deprecó `.toPromise()` en favor de `firstValueFrom()` o `lastValueFrom()`.

**Soluciones:** reemplazar `.toPromise()` por `firstValueFrom(observable$)` en todos los servicios.

**En este proyecto:** documentado en la skill `rxjs-to-promise-refactor`. Refactorizado en los servicios de Angular para ser compatibles con SSR.

### 6.3 Nombre de relación TypeORM ≠ clave esperada por el frontend

**Síntoma:** tablas del frontend muestran columnas vacías aunque los datos existen en la base.

**Causas probables:** la propiedad de relación en la entidad TypeORM se llama `usuario` pero el frontend espera `user`, o las relaciones no se cargan en la query.

**Soluciones:**
1. Asegurar que el `QueryBuilder` o `find()` incluya `relations: [...]`.
2. Alinear nombres de propiedades o usar DTOs que mapeen explícitamente.

**En este proyecto:** documentado en la skill `typeorm_relation_naming_mismatch`.

### 6.4 Imágenes de catálogo ausentes y botones inoperativos

**Síntoma:** la página de catálogo no muestra imágenes de productos o el botón «Añadir al carrito» no funciona.

**Causas probables:** URLs de imágenes rotas, datos incompletos desde el backend, estado del componente no actualizado.

**Soluciones:** verificar la respuesta del API de productos, comprobar que las URLs de imágenes son accesibles, revisar el change detection del componente.

**En este proyecto:** documentado en las skills `catalog_ui_debugging` y `catalog_debugging_procedure`.

---

## 7. CI/CD y despliegue (GitHub Actions, Docker, Nx)

### 7.1 Hallazgo CRITICAL de Trivy bloquea push a main

**Síntoma:** el job de Security Scan falla con severidad CRITICAL y el branch protection impide el merge.

**Causas probables:** vulnerabilidad conocida en una dependencia base de la imagen Docker o en un paquete npm.

**Soluciones:**
1. Actualizar la dependencia vulnerable o la imagen base.
2. Si es falso positivo, documentar la excepción.
3. Nunca saltarse el check de seguridad.

**En este proyecto:** documentado en memoria `project_security_scan_trivy_frontend_critical`. El workflow `ci.yml` ejecuta Trivy como check obligatorio.

### 7.2 Variable env a nivel de job rompe webpack

**Síntoma:** el build de un microservicio falla cuando se define `TS_NODE_PROJECT` u otra variable de entorno a nivel de job en `ci.yml` en lugar de a nivel de step.

**Causas probables:** la variable afecta a todos los pasos del job, incluyendo aquellos donde no aplica, alterando la resolución de tsconfig.

**Soluciones:** definir variables de entorno específicas a nivel de step, no de job.

**En este proyecto:** documentado en memoria `feedback_ci_env_job_level_webpack`.

### 7.3 Caché de Nx sirve builds obsoletos

**Síntoma:** tras editar un archivo fuente, `nx serve` o `nx build` sigue usando la versión anterior.

**Causas probables:** el hash de caché de Nx no detectó el cambio (archivos generados fuera del grafo, ediciones manuales en `dist/`).

**Soluciones:** usar `--skip-nx-cache` tras ediciones que Nx no rastrea correctamente.

**En este proyecto:** documentado en memoria `feedback_payment_service_mainjs` — `payment-service` genera su `main.js` de forma que Nx no siempre invalida la caché.

### 7.4 Clean del gateway borra services/ en build paralelo

**Síntoma:** al compilar el gateway y los microservicios en paralelo, el `clean` de webpack del gateway elimina los builds de `services/`.

**Causas probables:** ambos comparten `dist/apps/ecommerce-enterprise/backend/` y el clean por defecto borra todo el directorio.

**Soluciones:** configurar `clean: { keep: /^services[\\/]/ }` en el webpack del gateway.

**En este proyecto:** verificado en `apps/ecommerce-enterprise/backend/webpack.config.js` línea 8: `clean: { keep: /^services[\\/]/ }`. Documentado en memoria `project_gateway_clean_borra_services`.

### 7.5 --testPathPattern no aísla un spec en nx test

**Síntoma:** pasar `--testPathPattern=mi-spec` a `nx test` sigue ejecutando toda la suite.

**Causas probables:** Nx pasa los argumentos al runner de Jest de forma diferente; `--testPathPattern` no se propaga correctamente.

**Soluciones:** usar la sintaxis específica de Nx para filtrar specs o invocar Jest directamente cuando se necesite aislamiento.

**En este proyecto:** documentado en memoria `project_gateway_test_suite_pitfall`.

### 7.6 Imagen Docker incompatible con el lockfile

**Síntoma:** `yarn install` dentro del Dockerfile falla exigiendo Node >=22 pero la imagen base usa Node 18 o 20.

**Causas probables:** el `package.json` o el lockfile declara `engines.node >= 22` y el Dockerfile usa una imagen anterior.

**Soluciones:** alinear la imagen base del Dockerfile con el requisito de Node.

**En este proyecto:** los Dockerfiles usan `node:24-alpine` porque el lockfile exige Node >=22. Documentado en memoria `project_docker_node24_base_image`.

---

## 8. Entorno local y tooling

### 8.1 Daemon de Nx mata procesos nx serve en segundo plano

**Síntoma:** al lanzar múltiples `nx serve` en background, los procesos anteriores se cierran inesperadamente.

**Causas probables:** el daemon de Nx gestiona el ciclo de vida de los procesos y puede terminar los que considera huérfanos.

**Soluciones:** desactivar el daemon con `NX_DAEMON=false` antes de lanzar los servicios.

**En este proyecto:** documentado en memoria `feedback_nx_daemon_mata_serve`. El 2026-12-24 los cinco servicios se cayeron mutuamente hasta aplicar esta variable.

### 8.2 Orden de arranque de microservicios

**Síntoma:** servicios que fallan al arrancar porque sus dependencias (BD, Redis, otros servicios) aún no están listos.

**Causas probables:** arrancar todo en paralelo sin respetar dependencias.

**Soluciones:** arrancar secuencialmente: infraestructura (PostgreSQL, Redis) → libs → microservicios → gateway → frontend.

**En este proyecto:** documentado en memoria `feedback_script_execution_order`. Existen scripts `dev.bat` / `dev.sh` que orquestan el arranque.

### 8.3 Redis en Windows (build Cygwin)

**Síntoma:** Redis no arranca o no persiste datos correctamente en Windows.

**Causas probables:** usar el ejecutable nativo de Windows sin la configuración adecuada, o mezclar builds.

**Soluciones:** arrancar desde `C:\Redis` con `redis.windows.conf` explícito.

**En este proyecto:** documentado en memoria `feedback_redis_rdb_smtp_fix`.

### 8.4 PowerShell 5.1 sin operador ?? (null-coalescing)

**Síntoma:** scripts de PowerShell fallan con errores de sintaxis al usar `??`.

**Causas probables:** el operador `??` requiere PowerShell 7+; Windows 10/11 trae 5.1 por defecto.

**Soluciones:** sustituir `??` por `if ($null -eq $var) { ... }` o usar `$var ?? $default` solo en PS 7+.

**En este proyecto:** documentado en memoria `user_powershell_51_sin_operador_coalescencia`.

### 8.5 Comillas escapadas en comandos PowerShell lanzados desde cmd

**Síntoma:** errores de parseo al ejecutar `powershell -Command "..."` desde `cmd.exe`.

**Causas probables:** escapar comillas con `\'` dentro de `-Command` no funciona en PowerShell 5.1 desde cmd.

**Soluciones:** usar comillas simples sin escapar o `-NoProfile -Command` con la cadena correctamente formada.

**En este proyecto:** documentado en memoria `user_powershell_command_comillas_escapadas`.

---

## 9. Seguridad

### 9.1 Secretos expuestos en repositorio o imágenes Docker

**Síntoma:** escáneres SAST detectan tokens, contraseñas o claves API commiteados o embebidos en imágenes.

**Causas probables:** `.env` commiteado, credenciales hardcodeadas, secrets en argumentos de build de Docker.

**Soluciones:**
1. Usar `.gitignore` estricto para archivos de entorno.
2. Inyectar secretos en runtime mediante Kubernetes Secrets o variables de entorno seguras.
3. Rotar cualquier credencial expuesta inmediatamente.

**En este proyecto:** la Fase 0 de higiene cerró 12 commits limpiando secretos. Documentado en [SECURITY.md](./SECURITY.md), [ROTACION_CREDENCIALES.md](./ROTACION_CREDENCIALES.md) y [K8S_SECRET.md](./K8S_SECRET.md).

### 9.2 Admin sin MFA provoca 401 en tests e2e

**Síntoma:** la suite e2e falla con 401 al autenticar como admin.

**Causas probables:** el login del backend exige `mfaEnabled: true` y `emailVerificado: true` en el usuario de semilla.

**Soluciones:** asegurar que el script de seed cree el admin con ambos campos.

**En este proyecto:** documentado en memoria `project_e2e_admin_semilla_mfa`. Sin estos campos la suite backend-e2e da 401.

### 9.3 Cumplimiento PCI DSS en flujos de pago

**Síntoma:** auditoría de seguridad cuestiona cómo se manejan los datos de tarjetas.

**Causas probables:** almacenar PAN/CVV en bases de datos propias, logs con datos sensibles, falta de segmentación de red.

**Soluciones:** delegar todo manejo de datos de tarjeta a la pasarela certificada (SAQ A), nunca loguear datos sensibles, documentar la arquitectura de cumplimiento.

**En este proyecto:** documentado en [PCI-DSS-COMPLIANCE.md](./PCI-DSS-COMPLIANCE.md). El flujo usa SAQ A y los datos de tarjeta nunca tocan los microservicios.

---

## 10. Observabilidad y operación

### 10.1 Alertas que no disparan notificaciones

**Síntoma:** incidentes que se descubren manualmente porque las alertas no llegaron al canal de notificación.

**Causas probables:** reglas de Alertmanager mal configuradas, canales de notificación rotos, umbrales demasiado holgados.

**Soluciones:** probar las alertas periódicamente, verificar la configuración de `alert_rules.yml` y `alertmanager-config.yml`.

**En este proyecto:** la observabilidad está documentada en [OBSERVABILIDAD.md](./OBSERVABILIDAD.md) y los umbrales en [SLO.md](./SLO.md). Los archivos `alert_rules.yml` y `alertmanager-config.yml` están en la raíz del repo.

### 10.2 Backup no restaurable

**Síntoma:** al intentar restaurar un backup de base de datos, el dump está corrupto o incompleto.

**Causas probables:** backup no verificado tras la generación, disco lleno durante el dump, versión incompatible de pg_dump.

**Soluciones:** programar restauraciones de prueba periódicas en una base aislada, registrar cada prueba.

**En este proyecto:** documentado en [BACKUP_RESTORE.md](./BACKUP_RESTORE.md). El 2026-12-19 se ejecutó una restauración verificada de verdad (memoria `project_backup_restore_verificado`).

### 10.3 Incidente sin clasificación de severidad

**Síntoma:** un problema de producción escala sin que nadie sepa quién debe responder ni con qué prioridad.

**Causas probables:** falta de plan de respuesta a incidentes o desconocimiento del mismo.

**Soluciones:** definir SEV1–SEV4 con criterios claros, establecer CSIRT y playbooks.

**En este proyecto:** documentado en [INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md). Los incidentes que afectan dinero o stock real se tratan como SEV1/SEV2.

---

## Referencias cruzadas

| Documento | Relación |
|---|---|
| [RUNBOOKS.md](./RUNBOOKS.md) | Índice de runbooks operativos |
| [REINTENTOS_Y_DLQ.md](./REINTENTOS_Y_DLQ.md) | Política de reintentos por flujo |
| [CONCILIACION_ENZONA.md](./CONCILIACION_ENZONA.md) | Cuadre de pagos con EnZona |
| [ADR-001](../decisiones/ADR-001-outbox-transaccional.md) | Outbox transaccional |
| [ADR-002](../decisiones/ADR-002-redis-streams-dlq.md) | Redis Streams + DLQ |
| [ADR-003](../decisiones/ADR-003-qr-estatico-enzona.md) | QR estático EnZona |
| [ADR-004](../decisiones/ADR-004-conciliacion-enzona.md) | Conciliación EnZona |
| [SECURITY.md](./SECURITY.md) | Seguridad y operaciones |
| [SLO.md](./SLO.md) | Umbrales de servicio |
| [OBSERVABILIDAD.md](./OBSERVABILIDAD.md) | Stack de monitorización |
| [INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md) | Plan de respuesta a incidentes |
| [BACKUP_RESTORE.md](./BACKUP_RESTORE.md) | Procedimiento de backup/restauración |
| [ROTACION_CREDENCIALES.md](./ROTACION_CREDENCIALES.md) | Checklist de rotación de credenciales |
| [PCI-DSS-COMPLIANCE.md](./PCI-DSS-COMPLIANCE.md) | Cumplimiento PCI DSS |
| [K8S_SECRET.md](./K8S_SECRET.md) | Gestión de secrets en Kubernetes |