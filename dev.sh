#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# dev.sh — Inicia Redis y los micro-servicios (equiv a dev.bat)
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Cargar variables de entorno
source ./setup-env.sh .env 2>/dev/null || true

echo "🚀 Iniciando Redis..."
redis-server --daemonize yes

echo "🚀 Iniciando todos los servicios con yarn..."
yarn service:all &
yarn dev:all &

wait
