#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# start-ecommerce.sh — Levanta todo con Docker Compose
# Equivalente a start-ecommerce.bat
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "============================================"
echo "  E-Commerce Enterprise - Startup Script"
echo "============================================"
echo ""

echo "Starting services with Docker Compose..."
docker-compose up -d

echo ""
echo "Waiting for services to start..."
sleep 10

echo ""
echo "============================================"
echo "  Services Started!"
echo "============================================"
echo ""
echo "Frontend:  http://localhost:4200"
echo "Backend:   http://localhost:3000"
echo "Swagger:   http://localhost:3000/api/docs"
echo "Odoo:      http://localhost:8069"
echo ""
echo "To stop services: docker-compose down"
echo "To view logs:     docker-compose logs -f"
