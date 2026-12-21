#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# testing.sh — Ejecuta tests del backend y frontend
# Equivalente a testing.bat
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "Corriendo Testing..."
yarn nx test ecommerce-backend
yarn nx test ecommerce-frontend
