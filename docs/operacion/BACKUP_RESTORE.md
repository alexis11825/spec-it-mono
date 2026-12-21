# Backup y restauración de PostgreSQL

**Última verificación real:** 19 de diciembre de 2026 (ver §5)
**RTO objetivo:** < 4 h · **RPO objetivo:** < 24 h (backup automático cada 6 h)

---

## 1. Qué se respalda

| Componente | Mecanismo | Frecuencia | Retención |
|---|---|---|---|
| PostgreSQL (`ecommerce`) | `pg_dump --format=plain \| gzip` | cada 6 h (contenedor `backup`) | `BACKUP_RETENTION_DAYS` (7 por defecto) |
| Redis | `redis-cli --rdb` | cada 6 h | 7 días |
| Odoo (BD + filestore) | `/web/database/backup` (zip) | cada 6 h | 7 días |

Scripts:

- `scripts/backup.sh` — corre dentro del contenedor `backup` (docker compose).
- `scripts/backup-local.sh` — backup desde la máquina host (pg_dump + redis-cli + curl).
- `scripts/restore-postgres.mjs` — restauración verificable, **multiplataforma** (Windows/Linux, sin gzip ni bash).
- `scripts/restore-postgres.sh` — equivalente para servidores Linux con `gunzip`/`psql`.

---

## 2. Restauración completa en entorno limpio (procedimiento)

```bash
# 1) Elegir un dump
ls -lh backups/20261219/

# 2) Restaurar en una base NUEVA (nunca sobre la de trabajo)
node scripts/restore-postgres.mjs \
  backups/20261219/postgres_20261219_020000.sql.gz \
  ecommerce_restore_test \
  --verify-against ecommerce

# 3) El script: dropdb+cratedb del destino, restaura, cuenta errores de psql
#    y compara filas de users/products/orders/order_items/payments/
#    inventory_items/outbox_mensaje/migrations contra la base origen.

# 4) Limpieza cuando ya no se necesite
dropdb ecommerce_restore_test
```

El script **se niega** a restaurar sobre `DB_NAME` (la base de trabajo) para
evitar un borrado accidental.

### Verificación mínima exigida tras restaurar

1. `psql -d <destino> -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"` → mismo número que el origen.
2. Conteos de las 8 tablas críticas iguales al origen (el script lo hace con `--verify-against`).
3. `psql -d <destino> -c "SELECT count(*) FROM migrations;"` → migraciones presentes.
4. Opcional: arrancar el gateway contra la base restaurada y probar `GET /health/readiness`.

---

## 3. Restauración de emergencia (sobre la base de trabajo)

Solo en incidente real y con la aplicación detenida:

```bash
docker compose stop gateway product-service order-service payment-service inventory-service notification-service
docker compose exec -T postgres dropdb -U "$DB_USERNAME" "$DB_NAME"
docker compose exec -T postgres createdb -U "$DB_USERNAME" "$DB_NAME"
gunzip -c backups/<fecha>/postgres_<ts>.sql.gz | docker compose exec -T postgres psql -U "$DB_USERNAME" -d "$DB_NAME"
docker compose start gateway product-service order-service payment-service inventory-service notification-service
```

Después: revisar `outbox_mensaje` y `dlq_mensaje` (mensajes generados en la
ventana perdida), conciliar pagos con EnZona (`yarn conciliacion:enzona`) y
registrar el incidente.

---

## 4. Verificación periódica recomendada

| Frecuencia | Acción | Responsable |
|---|---|---|
| Mensual | Restaurar el último dump en `ecommerce_restore_test` y comparar conteos | Operaciones |
| Trimestral | Simulacro completo (parar stack, restaurar, arrancar, E2E) | Operaciones + Desarrollo |
| Tras cambio de esquema | Repetir la verificación y anotar en §5 | Quien migró |

---

## 5. Registro de restauraciones verificadas

| Fecha | Origen | Destino | Resultado | Detalle |
|---|---|---|---|---|
| **2026-12-19** | `ecommerce` (11 MB, 33 tablas) — dump con `pg_dump 15.3` | `ecommerce_restore_test` (base creada desde cero) | ✅ **OK, 0 errores** | Dump comprimido 136,7 KB / 510,5 KB SQL. `psql exit=0`, 0 líneas ERROR. Conteos idénticos al origen: users 8, products 25, orders 200, order_items 162, payments 73, inventory_items 5, outbox_mensaje 111, migrations 25. |

Comandos exactos usados el 2026-12-19 (Windows, sin gzip ni bash):

```bat
pg_dump -h localhost -U postgres -d ecommerce --format=plain --no-owner --no-privileges -f backups\restore-test\ecommerce_20261219.sql
node -e "const fs=require('fs'),z=require('zlib');const f='backups/restore-test/ecommerce_20261219.sql';fs.writeFileSync(f+'.gz',z.gzipSync(fs.readFileSync(f)));fs.unlinkSync(f);"
node scripts/restore-postgres.mjs backups/restore-test/ecommerce_20261219.sql.gz ecommerce_restore_test --verify-against ecommerce
```

> Nota: el entorno de producción de referencia son datos de prueba (desde
> agosto 2026 la base local solo contiene datos de prueba); la prueba valida el
> procedimiento y la integridad del dump, no el volumen de producción.