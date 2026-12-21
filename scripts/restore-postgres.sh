#!/bin/sh
# ──────────────────────────────────────────────────────────────
# E-Commerce Enterprise — Restauración verificable de PostgreSQL
#
# Restaura un dump .sql.gz en una base LIMPIA (la crea y la llena desde cero)
# y verifica el resultado con conteos de las tablas críticas.
#
# Uso:
#   ./scripts/restore-postgres.sh <backup.sql.gz> [db_destino]
#
# Ejemplo (prueba de restauración, sin tocar la base real):
#   ./scripts/restore-postgres.sh backups/20261219/postgres_20261219_020000.sql.gz \
#     ecommerce_restore_test
#
# Requiere: psql, createdb, dropdb, gunzip, pg_dump (cliente PostgreSQL 15).
# Credenciales: PG* del entorno o las DB_* del .env del proyecto.
# ──────────────────────────────────────────────────────────────
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

if [ $# -lt 1 ]; then
  echo "Uso: $0 <backup.sql.gz> [db_destino]"
  exit 1
fi

BACKUP_FILE="$1"
TARGET_DB="${2:-ecommerce_restore_test}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "ERROR: no existe el fichero $BACKUP_FILE"
  exit 1
fi

# Cargar .env si existe (sin sobrescribir variables ya definidas)
if [ -f "${PROJECT_DIR}/.env" ]; then
  set -a
  . "${PROJECT_DIR}/.env"
  set +a
fi

PGHOST="${PGHOST:-${DB_HOST:-localhost}}"
PGPORT="${PGPORT:-${DB_PORT:-5432}}"
PGUSER="${PGUSER:-${DB_USERNAME:-postgres}}"
export PGHOST PGPORT PGUSER
if [ -n "${DB_PASSWORD:-}" ]; then
  export PGPASSWORD="$DB_PASSWORD"
fi

echo "== Restauración verificable de PostgreSQL =="
echo "Dump:    $BACKUP_FILE"
echo "Destino: ${PGUSER}@${PGHOST}:${PGPORT}/${TARGET_DB} (se crea desde cero)"

if [ "$TARGET_DB" = "${DB_NAME:-ecommerce}" ]; then
  echo "ERROR: el destino no puede ser la base de trabajo (${TARGET_DB})."
  echo "       Usa un nombre distinto (p. ej. ecommerce_restore_test)."
  exit 1
fi

echo "[1/5] Eliminando ${TARGET_DB} si existía..."
dropdb --if-exists "$TARGET_DB"

echo "[2/5] Creando base limpia ${TARGET_DB}..."
createdb "$TARGET_DB"

echo "[3/5] Restaurando dump..."
# ON_ERROR_STOP=0: los dumps de Odoo/extensiones pueden fallar en objetos que ya
# existen; los errores se cuentan y se revisan al final.
LOG=$(mktemp)
set +e
gunzip -c "$BACKUP_FILE" | psql -d "$TARGET_DB" -v ON_ERROR_STOP=0 > "$LOG" 2>&1
PSQL_EXIT=$?
set -e

ERRORES=$(grep -c '^psql:.*ERROR' "$LOG" 2>/dev/null || true)
echo "      psql exit=${PSQL_EXIT}, líneas ERROR=${ERRORES:-0}"
if [ "${ERRORES:-0}" -gt 0 ]; then
  echo "      Primeros errores (revisar si son esperados):"
  grep '^psql:.*ERROR' "$LOG" | head -5
fi
rm -f "$LOG"

echo "[4/5] Verificando contenido..."
TABLAS=$(psql -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'" -d "$TARGET_DB")
echo "      Tablas en public: $TABLAS"

for t in users products orders order_items payments inventory_items outbox_mensaje; do
  if psql -tAc "SELECT to_regclass('public.${t}')" -d "$TARGET_DB" | grep -q "$t"; then
    N=$(psql -tAc "SELECT count(*) FROM ${t}" -d "$TARGET_DB")
    echo "      ${t}: ${N} filas"
  else
    echo "      ${t}: (tabla no presente en el dump)"
  fi
done

echo "[5/5] Verificando integridad mínima..."
psql -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name = 'migrations'" -d "$TARGET_DB" >/dev/null
MIGR=$(psql -tAc "SELECT count(*) FROM migrations" -d "$TARGET_DB" 2>/dev/null || echo 'n/a')
echo "      Migraciones aplicadas: ${MIGR}"

if [ "${PSQL_EXIT}" -ne 0 ]; then
  echo "ADVERTENCIA: psql terminó con ${PSQL_EXIT}; revisa los errores anteriores."
fi

echo ""
echo "✔ Restauración completada en ${TARGET_DB}."
echo "  Registra la fecha y el resultado en docs/operacion/BACKUP_RESTORE.md."
echo "  Limpieza: dropdb ${TARGET_DB}"