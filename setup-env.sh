#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# setup-env.sh — Carga las variables de entorno desde .env
# Uso:  source setup-env.sh          (para la shell actual)
#       ./setup-env.sh               (ejecuta y sale)
# ──────────────────────────────────────────────────────────────
set -euo pipefail

ENV_FILE="${1:-.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "❌ No se encontró $ENV_FILE"
  echo "   Uso: source setup-env.sh [ruta-al-.env]"
  return 2>/dev/null || exit 1
fi

echo "📋 Cargando variables desde $ENV_FILE ..."

while IFS='=' read -r key value; do
  # Ignorar líneas vacías y comentarios
  [[ -z "$key" || "$key" =~ ^[[:space:]]*# ]] && continue
  # Quitar comillas circundantes
  value="${value#\"}" ; value="${value%\"}"
  value="${value#\'}" ; value="${value%\'}"
  # Exportar
  export "$key=$value"
done < <(grep -v '^\s*#' "$ENV_FILE" | grep -v '^\s*$')

echo "✅ Variables de entorno cargadas desde $ENV_FILE"
