#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# create-db.sh — Crea la base de datos, corre migraciones y seed
# Equivalente a create-db.bat / create-db.ps1
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [[ ! -f ".env" ]]; then
  echo "❌ No se encontró .env. Créalo antes de ejecutar este script."
  exit 1
fi

# Cargar variables de entorno
source ./setup-env.sh .env

echo "Creating database for spec-it-mono project..."

echo "Running database creation script..."
yarn db:create

echo "✅ Database created successfully!"

echo "Running database migrations..."
yarn db:migrate

echo "✅ Database migrations completed successfully!"

read -rp "Do you want to seed the database with default data? (y/N) " seed
if [[ "$seed" =~ ^[Yy]$ ]]; then
  echo "Seeding database with default data..."
  yarn db:seed
  echo "✅ Database seeded successfully!"
fi

echo "Database creation process completed."
