#!/bin/bash
# Script para crear la base de datos PostgreSQL para la aplicación

# Valores por defecto
DEFAULT_DB_HOST="localhost"
DEFAULT_DB_PORT="5432"
DEFAULT_DB_USER="postgres"
DEFAULT_DB_PASSWORD="postgres"
DEFAULT_DB_NAME="spec_it_db"

# Usar variables de entorno si están definidas, de lo contrario usar valores por defecto
DB_HOST="${DB_HOST:-$DEFAULT_DB_HOST}"
DB_PORT="${DB_PORT:-$DEFAULT_DB_PORT}"
DB_USER="${DB_USER:-$DEFAULT_DB_USER}"
DB_PASSWORD="${DB_PASSWORD:-$DEFAULT_DB_PASSWORD}"
DB_NAME="${DB_NAME:-$DEFAULT_DB_NAME}"

echo "Creando base de datos: $DB_NAME en $DB_HOST:$DB_PORT"

# Comando para conectarse a PostgreSQL y crear la base de datos
# Primero verifica si la base de datos ya existe
DB_EXISTS=$(PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME';" 2>/dev/null)

if [ "$DB_EXISTS" = '1' ]; then
    echo "La base de datos '$DB_NAME' ya existe."
else
    echo "Creando la base de datos '$DB_NAME'..."
    PGPASSWORD="$DB_PASSWORD" createdb -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$DB_NAME"
    
    if [ $? -eq 0 ]; then
        echo "Base de datos '$DB_NAME' creada exitosamente."
    else
        echo "Error al crear la base de datos '$DB_NAME'."
        exit 1
    fi
fi

echo "La base de datos está lista para ser usada por la aplicación."