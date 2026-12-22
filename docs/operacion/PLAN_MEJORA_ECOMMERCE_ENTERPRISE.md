# Plan de mejora de `apps/ecommerce-enterprise`

**Fecha:** 16 de diciembre de 2026
**Base:** evaluación técnica hecha sobre el código real del repositorio (mediciones propias, no impresiones).
**Objetivo:** llevar la aplicación de una nota combinada de **76/100** a **≥ 88/100** sin reescribir la arquitectura, que ya es sólida.

---

## 1. Veredicto de partida

| Criterio | Nota | Comentario |
|---|---:|---|
| Alcance funcional y complejidad del dominio | 88 | ERP + pasarela de pago + reserva de stock por eventos |
| Arquitectura (patrones y fronteras de servicio) | 85 | Outbox, saga, DLQ, circuit breaker, idempotencia |
| Calidad y consistencia del backend | 72 | Buena estructura, deuda en validación y guards |
| Calidad del frontend | 75 | 57 componentes standalone, SSR, 9 áreas funcionales |
| Estrategia de pruebas | 68 | 192 archivos `.spec`, pero profundidad no verificada |
| CI/CD e infraestructura | 80 | Pipeline completo con SAST y Trivy; k8s con HPA |
| Documentación | 74 | README de 1 886 líneas, pero ~40 informes sueltos en la raíz |
| **Proceso y control de versiones** | **25** | `git ls-files` devuelve **10 archivos** en todo el repo |
| Postura de seguridad | 58 | Mejoras aplicadas, pero secretos y autorización pendientes |
| **Complejidad** | **84** | Sistema genuinamente no trivial |
| **Profesionalismo** | **71** | La ingeniería *dentro* del código supera a la de *alrededor* |
| **Nota combinada** | **76** | |

### Evidencia medida (16/12/2026)

- **582** archivos de código (`.ts`, `.html`, `.scss`, `.css`) y **~66 219 líneas**.
- **192** archivos `.spec` con **~21 913 líneas** (≈33 % del total).
- Backend: **~35 583 líneas** (gateway + 5 microservicios + 5 proyectos e2e).
- Frontend: **~28 898 líneas**, **57 componentes**, 9 áreas de funcionalidad.
- `README.md`: **1 886 líneas**, con historial por rondas y versión semántica.
- `.github/workflows/ci.yml`: lint → Semgrep → `yarn audit` → unitarias con cobertura → e2e sobre PostgreSQL → build producción → Docker push → Trivy.
- `k8s/`: 8 manifiestos, incluidos ingress, configmap y políticas de escalado.
- **`git ls-files` → 10 archivos.** Todo `apps/ecommerce-enterprise` está sin versionar.

> **Nota de honestidad metodológica:** la suite de pruebas **no se ejecutó** durante esta sesión. La cifra de 192 specs demuestra inversión en pruebas, no que estén en verde ni que cubran lo crítico.

---

## 2. Diagnóstico: por qué 76 y no 90

1. **El código no está en Git.** Solo están versionados `libs/outbox/*` y un spec de Redis. No hay historial del 95 % del proyecto, ni revisión por pares, ni `bisect`, ni posibilidad de revertir.
2. **Secretos estructuralmente expuestos.** Existen `.env`, `.env.bak-odoo-fix`, `.env.production` y `.env.staging` en la raíz. El `.gitignore` **des-ignora explícitamente** `.env.staging` y `.env.production`, lo que los hace candidatos a ser versionados con credenciales reales.
3. **Documentación dispersa.** ~40 informes `.md` en la raíz del monorepo, cuando existe `docs/`. El README es excelente; su vecindario no.
4. **Deuda de autorización y validación.** Persisten hallazgos de auditorías anteriores sin cerrar (escalada de privilegios vía `rol`, microservicios sin `Guards`, webhook que marca `paid` sin validar el estado real).
5. **Factor autobús = 1.** Un solo desarrollador conoce el sistema completo.
6. **Profundidad de pruebas no demostrada.** No hay umbral de cobertura exigido en CI ni evidencia reciente de ejecución completa.

---

## 3. Plan por fases

### Fase 0 — Higiene de repositorio y secretos (P0, bloqueante)

**Objetivo:** que el proyecto sea reproducible, auditable y reversible. Sin esto, ninguna otra mejora es sostenible.

| # | Acción | Criterio de aceptación |
|---|---|---|
| 0.1 | Auditar `.env*` y rotar toda credencial que haya estado en texto plano: `ENZONA_*`, `ODOO_*`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, SMTP, credenciales de PostgreSQL | Secretos nuevos, ninguno reutilizado |
| 0.2 | Corregir `.gitignore`: eliminar las negaciones `!.env.staging` y `!.env.production`; mantener solo `.env.example` | `git check-ignore -v .env.production` responde con una regla |
| 0.3 | Sustituir los `.env` versionables por plantillas sin valores reales | `.env.example` documenta todas las variables, sin valores |
| 0.4 | Añadir el árbol completo al control de versiones en commits temáticos (no un único commit gigante): `libs/*`, `backend/src`, `backend/services/*`, `frontend/src`, `k8s`, `.github`, documentación | `git ls-files` reporta > 500 archivos |
| 0.5 | Verificar que no se cuela nada sensible: `git ls-files | Select-String -Pattern '\.env|\.pem|\.key'` | Salida vacía |
| 0.6 | Crear `.gitattributes` con finales de línea normalizados y marcar binarios | `git status` limpio tras checkout en otra máquina |
| 0.7 | Activar protección de rama y flujo PR en GitHub (aunque el equipo sea de una persona, obliga a revisar el diff) | Rama `main` protegida, CI obligatorio para merge |

**Comandos de apoyo (Windows / `cmd.exe`):**

```bat
git check-ignore -v .env.production
git add libs/outbox libs/redis libs/contracts libs/db libs/enzona-sdk
git add apps/ecommerce-enterprise/backend
git add apps/ecommerce-enterprise/frontend
git add apps/ecommerce-enterprise/k8s .github
```

> Si alguna credencial llegó a commitearse en el pasado, la rotación es obligatoria y además hay que purgar el historial con `git filter-repo`. Rotar sin purgar deja la clave en el historial.

---

### Fase 1 — Seguridad y autorización (P0/P1)

**Objetivo:** cerrar los hallazgos de las auditorías de agosto y noviembre que siguen abiertos.

| # | Acción | Dónde mirar | Criterio de aceptación |
|---|---|---|---|
| 1.1 | Impedir la auto-asignación de `rol` en `PATCH /users/:id` | `backend/src/app/users/` (`actualizar-usuario.dto.ts`, `users.service.ts`) | Un usuario con rol `customer` recibe `403` al intentar elevarse; test e2e que lo prueba |
| 1.2 | Validar el estado real del pago antes de marcar la orden como pagada | `payment-service/src/app/payment.service.ts` + `order-service/src/app/saga/orden.saga.ts` | Un webhook con `status: 'failed'` deja la orden en `pending`, no en `paid` |
| 1.3 | Añadir `Guards` reales en los microservicios (no `jwt.decode` sin verificar) | `order-service`, `inventory-service`, `product-service` | Petición sin token válido → `401` en cada servicio, no solo en el gateway |
| 1.4 | `ValidationPipe` global con `whitelist: true` y `forbidNonWhitelisted` en el gateway | `backend/src/main.ts` | Payloads con campos extra son rechazados con `400` |
| 1.5 | Autorizar el endpoint de cupones y validar el descuento en servidor | `coupon-proxy.controller.ts`, `coupon.service.ts`, `order.service.ts` | Un cupón inventado o un total negativo es rechazado; test unitario del cálculo |
| 1.6 | Verificar HMAC de webhooks en todos los proveedores y registrar intentos inválidos | `payment-service` | Webhook con firma alterada → `401` y entrada en auditoría |
| 1.7 | Revisar el `Secret` de k8s frente a los `.env` | `k8s/` | Ninguna credencial duplicada en texto plano en manifiestos |

---

### Fase 2 — Correctitud del dominio (P1)

**Objetivo:** eliminar los fallos que producen pérdida de dinero o de stock, que son los más caros en producción.

| # | Acción | Criterio de aceptación |
|---|---|---|
| 2.1 | Cerrar la ventana de sobreventa: la deducción de stock debe ser atómica y respetar reservas | Prueba de concurrencia: 2 compras simultáneas de la última unidad → exactamente 1 confirma |
| 2.2 | Revisar el cron de sincronización (5 s) para que no pise reservas activas | Test que demuestra que una reserva vigente sobrevive a una sincronización |
| 2.3 | Garantizar que el Outbox sea transaccional en todos los servicios | Test que fuerza un fallo tras escribir la orden y verifica que el mensaje no se publica |
| 2.4 | Idempotencia extremo a extremo en creación de pago y webhook | Dos webhooks idénticos → un solo `payment.completed` |
| 2.5 | Política de reintentos y DLQ documentada, con reproceso manual probado | Un mensaje envenenado acaba en DLQ y se puede reprocesar por script |
| 2.6 | Conciliación EnZona ↔ orden con informe de discrepancias | Script que detecta pagos sin orden y órdenes pagadas sin pago |

---

### Fase 3 — Calidad y pruebas (P1)

**Objetivo:** convertir "hay muchos specs" en "hay confianza verificable".

| # | Acción | Criterio de aceptación |
|---|---|---|
| 3.1 | Ejecutar la suite completa y registrar el estado real (verde/rojo, duración, fallos) | Informe `ESTADO_PRUEBAS.md` con el resultado del `nx run-many --target=test --all` |
| 3.2 | Fijar umbral de cobertura en CI (empezar por 60 % global y 80 % en `payment-service`, `order-service`, `inventory-service`) | El pipeline falla por debajo del umbral |
| 3.3 | Cobertura obligatoria de las 6 rutas de dinero: crear orden, aplicar cupón, crear pago, webhook OK, webhook KO, reembolso | Un test por ruta, mínimo |
| 3.4 | Añadir pruebas de contrato entre gateway y microservicios | Cambio de DTO rompe el contrato en CI |
| 3.5 | E2E de humo en staging tras cada despliegue (catálogo → carrito → pago mock → orden pagada → stock descontado) | Script reproducible de un solo comando |

> **Regla del proyecto:** `--testPathPattern` no aísla un spec en `nx test`; usar `-t` para filtrar por nombre de prueba o el proyecto concreto.

---

### Fase 4 — Operación y observabilidad (P2)

| # | Acción | Criterio de aceptación |
|---|---|---|
| 4.1 | Verificar que los `alert_rules.yml` y `alertmanager-config.yml` de la raíz estén realmente desplegados | Alerta disparada de prueba recibida en el canal correcto |
| 4.2 | Definir SLO por servicio (latencia p95, tasa de error, cola de Outbox atascada) | Panel con los 3 indicadores por servicio |
| 4.3 | Runbooks cortos: "orden atascada", "pago sin confirmar", "DLQ con mensajes", "stock descuadrado" | Un documento por escenario, con comandos copiables |
| 4.4 | Backup y restauración probados de PostgreSQL | Restauración completa en un entorno limpio, con fecha registrada |
| 4.5 | Separar configuración por entorno sin `localhost` ni valores por defecto silenciosos | Arranque en staging con variables explícitas, sin fallback |

---

### Fase 5 — Documentación e higiene del monorepo (P2)

| # | Acción | Criterio de aceptación |
|---|---|---|
| 5.1 | Mover los ~40 informes de la raíz a `docs/informes/` con prefijo de fecha | Raíz con ≤ 10 archivos `.md` |
| 5.2 | Separar `docs/` en `arquitectura/`, `operacion/`, `informes/`, `decisiones/` | Índice en `docs/README.md` |
| 5.3 | Registrar las decisiones de arquitectura como ADR (`docs/decisiones/ADR-00X-*.md`) | Al menos: outbox, Redis Streams con DLQ, QR estático, conciliación |
| 5.4 | Enlazar el README con `docs/` y eliminar duplicación | Ningún dato crítico solo en un informe suelto |
| 5.5 | Limpiar archivos basura de la raíz (`$null`, `$null)`, `💡`, `libs/libs.rar`) | Raíz limpia y sin binarios pesados |

---

## 4. Orden de ejecución recomendado

```
Fase 0 (repositorio + secretos)
   ↓
Fase 1.1 – 1.3 (autorización: escalada de rol, webhook, guards)
   ↓
Fase 3.1 (medir el estado real de las pruebas)
   ↓
Fase 2 (correctitud de dinero y stock)
   ↓
Fase 1.4 – 1.7 + Fase 3.2 – 3.5
   ↓
Fase 4 (operación)
   ↓
Fase 5 (documentación)
```

La Fase 3.1 se intercala pronto a propósito: saber si la suite está en verde cambia por completo el orden de lo que sigue.

---

## 5. Cómo se recalcula la nota

| Hito | Nota combinada esperada |
|---|---:|
| Estado actual | 76 |
| Fase 0 completa (código versionado + secretos rotados) | **83** |
| Fases 0 + 1 (seguridad y autorización cerradas) | **86** |
| Fases 0–3 (dinero y stock con pruebas) | **89** |
| Fases 0–5 | **92** |

La Fase 0 es la que más mueve la aguja por unidad de esfuerzo: no toca lógica de negocio y suma ~7 puntos.

---

## 6. Riesgos del plan

- **Rotar secretos rompe entornos activos.** Coordinar con staging y producción antes de cambiar `JWT_SECRET` (invalida sesiones) y las credenciales de EnZona y Odoo.
- **Versionar 66 000 líneas de golpe** genera un historial inútil. Hacer commits por área con mensajes que expliquen el dominio, no "cambios varios".
- **Fijar cobertura al 80 % de inmediato** paraliza el pipeline. Subir por tramos de 10 puntos.
- **Tocar la saga de órdenes** es la zona de mayor riesgo del sistema. Cualquier cambio en `orden.saga.ts` exige prueba de concurrencia y prueba de webhook fallido.

---

## 7. Definición de terminado

El plan se considera cumplido cuando, en una máquina limpia:

1. `git clone` trae el proyecto completo y `git ls-files` supera los 500 archivos.
2. No existe ningún secreto en el árbol de trabajo ni en el historial.
3. `nx run-many --target=lint --all` y `--target=test --all` corren en verde y el resultado está documentado.
4. Una compra de prueba completa el ciclo catálogo → pago → orden pagada → stock descontado sin intervención manual.
5. Un webhook con firma inválida o estado `failed` no altera el estado de la orden.
6. Existe un runbook y un panel por cada flujo crítico.
7. La raíz del monorepo tiene ≤ 10 archivos `.md` y `docs/` está indexado.


Resumen de lo hecho hoy:

- Evaluación: complejidad 84/100, profesionalismo 71/100, combinada 76/100, con evidencia medida del código.
- Documento: plan de mejora por fases (0 a 5), orden de ejecución, recálculo de nota y criterios de terminado, todo en español.
- Sin cambios en el código ni en plan.md.

Cuando retomes, el punto de entrada más rentable sigue siendo la Fase 0 (versionado + secretos): no toca lógica de negocio y es la que más sube la nota.