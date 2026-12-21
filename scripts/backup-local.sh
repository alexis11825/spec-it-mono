#!/bin/bash
# ──────────────────────────────────────────────────────────────
# E-Commerce Enterprise — Local backup script
#
# Run from the host machine (requires pg_dump, redis-cli, curl).
# Usage:  ./scripts/backup-local.sh [--restore FILE]
#
# Backup:  Creates timestamped .sql.gz + .rdb.gz in ./backups/
# Restore: --restore <file>  restores a PostgreSQL backup
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="${PROJECT_DIR}/backups"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"

# Load .env if present
if [ -f "${PROJECT_DIR}/.env" ]; then
  set -a
  . "${PROJECT_DIR}/.env"
  set +a
fi

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USERNAME:-postgres}"
DB_NAME="${DB_NAME:-ecommerce}"
REDIS_HOST="${REDIS_HOST:-localhost}"
REDIS_PORT="${REDIS_PORT:-6379}"

# ── Restore mode ────────────────────────────────────────────
if [ "${1:-}" = "--restore" ] && [ -n "${2:-}" ]; then
  RESTORE_FILE="$2"
  if [ ! -f "${RESTORE_FILE}" ]; then
    echo "ERROR: File not found: ${RESTORE_FILE}"
    exit 1
  fi

  echo "Restoring PostgreSQL from: ${RESTORE_FILE}"
  echo "Target: ${DB_HOST}:${DB_PORT}/${DB_NAME}"
  read -rp "This will DROP and recreate the database. Continue? [y/N] " confirm
  if [ "${confirm}" != "y" ] && [ "${confirm}" != "Y" ]; then
    echo "Aborted."
    exit 0
  fi

  gunzip -c "${RESTORE_FILE}" | PGPASSWORD="${DB_PASSWORD:-}" psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=0
  echo "Restore complete."
  exit 0
fi

# ── Backup mode ─────────────────────────────────────────────
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DAILY_DIR="${BACKUP_DIR}/$(date +%Y%m%d)"
mkdir -p "${DAILY_DIR}"

echo "=== E-Commerce Enterprise Backup ==="
echo "Timestamp: ${TIMESTAMP}"
echo "Output:    ${DAILY_DIR}/"
echo ""

# 1. PostgreSQL
PG_FILE="${DAILY_DIR}/postgres_${TIMESTAMP}.sql.gz"
echo "[1/3] PostgreSQL backup → ${PG_FILE}"
PGPASSWORD="${DB_PASSWORD:-}" pg_dump \
  -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" \
  --format=plain --no-owner --no-privileges \
  "${DB_NAME}" 2>/dev/null | gzip > "${PG_FILE}"
if [ -s "${PG_FILE}" ]; then
  SIZE=$(du -h "${PG_FILE}" | cut -f1)
  echo "  OK (${SIZE})"
else
  echo "  FAILED"
  rm -f "${PG_FILE}"
fi

# 2. Redis
REDIS_FILE="${DAILY_DIR}/redis_${TIMESTAMP}.rdb.gz"
echo "[2/3] Redis backup → ${REDIS_FILE}"
if command -v redis-cli >/dev/null 2>&1; then
  redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" BGSAVE >/dev/null 2>&1 || true
  sleep 2
  REDIS_RDB="/tmp/ecommerce_redis_dump_${TIMESTAMP}.rdb"
  if redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" --rdb "${REDIS_RDB}" 2>/dev/null; then
    gzip -c "${REDIS_RDB}" > "${REDIS_FILE}"
    rm -f "${REDIS_RDB}"
    SIZE=$(du -h "${REDIS_FILE}" | cut -f1)
    echo "  OK (${SIZE})"
  else
    echo "  SKIPPED (redis-cli --rdb failed)"
    rm -f "${REDIS_FILE}" "${REDIS_RDB}"
  fi
else
  echo "  SKIPPED (redis-cli not found)"
fi

# 3. Odoo filestore backup
ODOO_FILE="${DAILY_DIR}/odoo_${TIMESTAMP}.zip"
ODOO_URL="${ODOO_URL:-http://localhost:8069}"
ODOO_MASTER_PWD="${ODOO_MASTER_PWD:-admin}"
ODOO_DB_NAME="${ODOO_DB_NAME:-odoo}"
echo "[3/3] Odoo backup → ${ODOO_FILE}"
if curl -sf -o "${ODOO_FILE}" \
  "${ODOO_URL}/web/database/backup?master_pwd=${ODOO_MASTER_PWD}&name=${ODOO_DB_NAME}&backup_format=zip" \
  2>/dev/null && [ -s "${ODOO_FILE}" ]; then
  SIZE=$(du -h "${ODOO_FILE}" | cut -f1)
  echo "  OK (${SIZE})"
else
  echo "  SKIPPED (Odoo unavailable or master pwd not set)"
  rm -f "${ODOO_FILE}"
fi

# 4. Cleanup
echo ""
echo "Cleaning up backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f -mtime +"${RETENTION_DAYS}" -delete 2>/dev/null || true
find "${BACKUP_DIR}" -type d -empty -delete 2>/dev/null || true

echo ""
echo "=== Backup complete ==="
echo "Files in ${DAILY_DIR}/:"
ls -lh "${DAILY_DIR}/" 2>/dev/null || echo "  (empty)"
