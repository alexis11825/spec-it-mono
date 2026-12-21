# Scripts de gestión de base de datos

Este directorio contiene scripts para ayudarte con la creación e inicialización de la base de datos PostgreSQL para la aplicación.

## Scripts disponibles

### 1. create-db.ps1 (PowerShell)
Script para crear la base de datos en sistemas Windows.

**Uso:**
```powershell
# Usando valores por defecto
.\scripts\create-db.ps1

# Usando variables de entorno personalizadas
$env:DB_HOST="localhost"; $env:DB_PORT="5432"; $env:DB_USER="postgres"; $env:DB_PASSWORD="postgres"; $env:DB_NAME="spec_it_db"; .\scripts\create-db.ps1
```

### 2. create-db.sh (Bash)
Script para crear la base de datos en sistemas Unix/Linux/macOS.

**Uso:**
```bash
# Usando valores por defecto
bash scripts/create-db.sh

# Usando variables de entorno personalizadas
DB_HOST=localhost DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=spec_it_db bash scripts/create-db.sh
```

### 3. create-db.ts (TypeScript)
Script TypeScript para crear la base de datos, puede ser ejecutado directamente con ts-node.

**Uso:**
```bash
# Asegúrate de tener las dependencias instaladas
yarn add typeorm pg dotenv
yarn add -D ts-node

# Ejecutar el script
yarn ts-node scripts/create-db.ts
```

### 4. init-db.sql
Script SQL para inicializar la estructura de la base de datos (tablas, índices, etc.)

**Uso:**
```bash
# Conectar a la base de datos y ejecutar el script
psql -h localhost -p 5432 -U postgres -d spec_it_db -f scripts/init-db.sql
```

## Variables de entorno

Todos los scripts respetan las siguientes variables de entorno:

- `DB_HOST` (por defecto: localhost)
- `DB_PORT` (por defecto: 5432)
- `DB_USER` (por defecto: postgres)
- `DB_PASSWORD` (por defecto: postgres)
- `DB_NAME` (por defecto: spec_it_db)

## Notas importantes

1. Asegúrate de tener PostgreSQL instalado y en ejecución antes de ejecutar los scripts
2. El usuario especificado debe tener permisos para crear bases de datos
3. La aplicación usa TypeORM con `synchronize: false` en todos los entornos: el esquema se gestiona con las migraciones de `src/migrations` (`yarn migration:run`), no con init-db.sql
4. El script create-db.ps1 es el más apropiado para el sistema Windows que estás utilizando