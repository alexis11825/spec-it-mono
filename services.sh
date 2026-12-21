#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# services.sh — Inicia los 5 micro-servicios en background
# Equivalente a services.bat
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Cargar variables de entorno
source ./setup-env.sh .env 2>/dev/null || true

echo "🔧 Cargando micro-servicios..."

PORT=3001 yarn nx serve product-service &
PORT=3002 yarn nx serve order-service &
PORT=3003 yarn nx serve payment-service &
PORT=3004 yarn nx serve inventory-service &
PORT=3005 yarn nx serve notification-service &

echo "✅ 5 micro-servicios iniciados"
echo "   product-service      → http://localhost:3001"
echo "   order-service         → http://localhost:3002"
echo "   payment-service       → http://localhost:3003"
echo "   inventory-service      → http://localhost:3004"
echo "   notification-service   → http://localhost:3005"

wait
