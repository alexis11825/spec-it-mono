#!/bin/sh
# ──────────────────────────────────────────────────────────────
# E-Commerce Enterprise — Backup script
#
# Runs inside the 'backup' Docker container.
# Backs up: PostgreSQL (pg_dump), Redis (BGSAVE + copy), Odoo filestore.
# Retention: BACKUP_RETENTION_DAYS (default 7).
# Schedule: Runs every 6 hours via sleep loop.
# ──────────────────────────────────────────────────────────────
set -euo pipefail

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
BACKUP_DIR="/backups"
INTERVAL_S="${BACKUP_INTERVAL_SECONDS:-21600}"  # 6 hours

echo "[$(date -Iseconds)] Backup service started — interval=${INTERVAL_S}s retention=${RETENTION_DAYS}d"

# Install apk packages for redis-cli and other tools
apk add --no-cache redis 2>/dev/null || true

while true; do
  TIMESTAMP=$(date +%Y%m%d_%H%M%S)
  DAILY_DIR="${BACKUP_DIR}/$(date +%Y%m%d)"
  mkdir -p "${DAILY_DIR}"

  # ── 1. PostgreSQL backup ──────────────────────────────────
  echo "[$(date -Iseconds)] Starting PostgreSQL backup..."
  PG_FILE="${DAILY_DIR}/postgres_${TIMESTAMP}.sql.gz"
  if pg_dump --format=plain --no-owner --no-privileges 2>/dev/null | gzip > "${PG_FILE}"; then
    SIZE=$(du -h "${PG_FILE}" | cut -f1)
    echo "[$(date -Iseconds)] PostgreSQL backup OK: ${PG_FILE} (${SIZE})"
  else
    echo "[$(date -Iseconds)] ERROR: PostgreSQL backup failed"
    rm -f "${PG_FILE}"
  fi

  # ── 2. Redis backup ───────────────────────────────────────
  echo "[$(date -Iseconds)] Starting Redis backup..."
  REDIS_FILE="${DAILY_DIR}/redis_${TIMESTAMP}.rdb.gz"
  if command -v redis-cli >/dev/null 2>&1; then
    # Trigger BGSAVE and wait for completion
    redis-cli -h "${REDIS_HOST:-redis}" BGSAVE >/dev/null 2>&1 || true
    sleep 2

    # Copy the RDB file from the Redis data volume
    # The backup container shares the network but NOT the volume,
    # so we use redis-cli --rdb to dump remotely
    if redis-cli -h "${REDIS_HOST:-redis}" --rdb "/tmp/dump.rdb" 2>/dev/null; then
      gzip -c "/tmp/dump.rdb" > "${REDIS_FILE}"
      rm -f "/tmp/dump.rdb"
      SIZE=$(du -h "${REDIS_FILE}" | cut -f1)
      echo "[$(date -Iseconds)] Redis backup OK: ${REDIS_FILE} (${SIZE})"
    else
      echo "[$(date -Iseconds)] WARN: Redis RDB dump failed — skipping Redis backup"
      rm -f "${REDIS_FILE}"
    fi
  else
    echo "[$(date -Iseconds)] WARN: redis-cli not available — skipping Redis backup"
  fi

  # ── 3. Odoo filestore backup (via HTTP) ────────────────────
  echo "[$(date -Iseconds)] Starting Odoo database backup..."
  ODOO_FILE="${DAILY_DIR}/odoo_${TIMESTAMP}.zip"
  ODOO_HOST="${ODOO_HOST:-odoo}"
  ODOO_PORT="${ODOO_PORT:-8069}"
  ODOO_MASTER_PWD="${ODOO_MASTER_PWD:-admin}"
  ODOO_DB_NAME="${ODOO_DB_NAME:-odoo}"

  if wget -q -O "${ODOO_FILE}" \
    "http://${ODOO_HOST}:${ODOO_PORT}/web/database/backup?master_pwd=${ODOO_MASTER_PWD}&name=${ODOO_DB_NAME}&backup_format=zip" \
    2>/dev/null && [ -s "${ODOO_FILE}" ]; then
    SIZE=$(du -h "${ODOO_FILE}" | cut -f1)
    echo "[$(date -Iseconds)] Odoo backup OK: ${ODOO_FILE} (${SIZE})"
  else
    echo "[$(date -Iseconds)] WARN: Odoo backup failed (master pwd not configured or Odoo unavailable)"
    rm -f "${ODOO_FILE}"
  fi

  # ── 4. Cleanup old backups ────────────────────────────────
  echo "[$(date -Iseconds)] Cleaning up backups older than ${RETENTION_DAYS} days..."
  find "${BACKUP_DIR}" -type f -mtime +"${RETENTION_DAYS}" -delete 2>/dev/null || true
  # Remove empty directories
  find "${BACKUP_DIR}" -type d -empty -delete 2>/dev/null || true

  echo "[$(date -Iseconds)] Backup cycle complete — next run in ${INTERVAL_S}s"
  sleep "${INTERVAL_S}"
done
