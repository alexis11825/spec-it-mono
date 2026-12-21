# Guía de Migración: Windows → Linux

## Proyecto `apps/ecommerce-enterprise` en `spec-it-mono`

> Documento de referencia para migrar el entorno de desarrollo del monorepo **spec-it-mono** (proyecto ecommerce-enterprise) de Windows a una distribución Linux (Ubuntu/Debian recomendada).

---

## Tabla de Contenidos

1. [Visión General](#1-visión-general)
2. [Requisitos Previos en Linux](#2-requisitos-previos-en-linux)
3. [Cambio de Variables de Entorno](#3-cambio-de-variables-de-entorno)
4. [Scripts Windows-specific a Modificar](#4-scripts-windows-specific-a-modificar)
5. [Dependencia `win-ca` — Crítico](#5-dependencia-win-ca--crítico)
6. [Comandos `SET` en package.json](#6-comandos-set-en-packagejson)
7. [Redis en Linux](#7-redis-en-linux)
8. [PostgreSQL en Linux](#8-postgresql-en-linux)
9. [Certificados SSL/TLS y Odoo](#9-certificados-sslts-y-odoo)
10. [Docker y Docker Compose](#10-docker-y-docker-compose)
11. [Kubernetes (k8s)](#11-kubernetes-k8s)
12. [Scripts de Shell (.sh)](#12-scripts-de-shell-sh)
13. [Rutas de Archivos y Separadores](#13-rutas-de-archivos-y-separadores)
14. [Permisos de Archivos](#14-permisos-de-archivos)
15. [Configuración del Frontend](#15-configuración-del-frontend)
16. [Variables de Entorno Completas](#16-variables-de-entorno-completas)
17. [Comandos de Verificación Post-Migración](#17-comandos-de-verificación-post-migración)
18. [Checklist de Migración](#18-checklist-de-migración)

---

## 1. Visión General

### Arquitectura del Proyecto

```
spec-it-mono/                          # Monorepo Nx
├── apps/
│   └── ecommerce-enterprise/
│       ├── backend/                   # API Gateway (NestJS, puerto 3000)
│       │   └── services/             # Microservicios
│       │       ├── product-service/      # Puerto 3001
│       │       ├── order-service/         # Puerto 3002
│       │       ├── payment-service/       # Puerto 3003
│       │       ├── inventory-service/     # Puerto 3004
│       │       └── notification-service/  # Puerto 3005
│       └── frontend/                  # Angular 20 + SSR (puerto 4200)
├── libs/                             # Librerías compartidas
│   ├── app-modules/
│   ├── db/
│   ├── enzona-sdk/
│   ├── health/
│   ├── nestjs-bootstrap/
│   ├── observability/
│   ├── odoo-client/
│   ├── outbox/
│   ├── redis/
│   └── transfermovil-sdk/
├── scripts/                          # Scripts de utilidad
├── k8s/                              # Manifiestos Kubernetes
├── docker-compose.yml                # Infraestructura + microservicios
└── package.json                      # Scripts del monorepo
```

### Stack Tecnológico

| Componente | Tecnología |
|---|---|
| Monorepo | Nx 22.x |
| Backend | NestJS 11, TypeORM, CQRS |
| Frontend | Angular 20, SSR, Tailwind 4 |
| Base de datos | PostgreSQL 15 |
| Caché/Mensajería | Redis 7 (Pub/Sub) |
| ERP | Odoo 18 |
| Gateway de pagos | EnZona SDK, Transfermovil SDK |
| Contenedores | Docker, Docker Compose |
| Orquestación | Kubernetes (manifiestos en k8s/) |
| Proxy (prod) | Nginx |
| Package Manager | Yarn |

---

## 2. Requisitos Previos en Linux

### 2.1 Instalación de Herramientas Base

```bash
# Actualizar sistema
sudo apt update && sudo apt upgrade -y

# Node.js 20 (usar nvm para gestión de versiones)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.0/install.sh | bash
source ~/.bashrc
nvm install 20
nvm use 20
node --version  # Verificar: v20.x.x

# Yarn
corepack enable
corepack prepare yarn@stable --activate
yarn --version

# Git
sudo apt install git -y
git config --global core.autocrlf input   # IMPORTANTE: LF en Linux

# Herramientas de compilación (necesarias para bcrypt, sharp, etc.)
sudo apt install -y build-essential python3 libpq-dev

# OpenSSL (para generar secrets JWT)
sudo apt install openssl -y
```

### 2.2 Clonar el Repositorio

```bash
# Clonar (ajustar URL según tu remote)
git clone <URL_DEL_REPOSITORIO> ~/spec-it-mono
cd ~/spec-it-mono

# Configurar autocrlf (evitar problemas de line endings)
git config core.autocrlf input
git config core.eol lf
```

### 2.3 Instalar Dependencias

```bash
cd ~/spec-it-mono
yarn install
```

> **Nota:** Si hay errores con `bcrypt` o `sharp`, verifica que `build-essential` y `python3` estén instalados. Estos paquetes nativos requieren compilación en Linux.

---

## 3. Cambio de Variables de Entorno

### 3.1 Crear `.env` desde el template

```bash
cp .env.example .env
```

### 3.2 Variables que DEBEN actualizarse para Linux

| Variable | Valor en Windows | Valor en Linux | Notas |
|---|---|---|---|
| `DB_HOST` | `localhost` | `localhost` | Sin cambio si PostgreSQL es local |
| `DB_PASSWORD` | *(vacío o Windows password)* | *(password de Linux)* | Ver sección PostgreSQL |
| `REDIS_HOST` | `localhost` | `localhost` | Sin cambio si Redis es local |
| `ODOO_URL` | `http://localhost:8069` | `http://localhost:8069` | Sin cambio si Odoo es local |
| `HTTP_PROXY` | *(Windows proxy)* | *(Linux proxy o vacío)* | Eliminar si no se usa proxy |
| `HTTPS_PROXY` | *(Windows proxy)* | *(Linux proxy o vacío)* | Eliminar si no se usa proxy |
| `ENZONA_REJECT_UNAUTHORIZED` | `true` | `true` | Sin cambio |
| `CORS_ORIGINS` | `http://localhost:4200` | `http://localhost:4200` | Sin cambio |

### 3.3 Generar Secrets JWT

```bash
# Generar JWT_SECRET
openssl rand -base64 64 | tr -d '\n'
# Copiar el resultado a .env → JWT_SECRET=<resultado>

# Generar JWT_REFRESH_SECRET
openssl rand -base64 64 | tr -d '\n'
# Copiar el resultado a .env → JWT_REFRESH_SECRET=<resultado>
```

---

## 4. Scripts Windows-specific a Modificar

### 4.1 Archivos `.bat` y `.ps1` que NO existen en Linux

Los siguientes archivos son específicos de Windows y **no se ejecutan en Linux**. Se deben crear equivalentes en `.sh` o usar los scripts TypeScript existentes:

| Archivo Windows | Propósito | Alternativa Linux |
|---|---|---|
| `create-db.bat` | Crear base de datos | `yarn db:create` (usa `scripts/create-db.ts`) |
| `create-db.ps1` | Crear base de datos (PowerShell) | `yarn db:create` |
| `dev.bat` | Levantar servicios en desarrollo | Ver sección 6 |
| `generate-project-summary.ps1` | Generar resumen del proyecto | `node generate-project-summary.js` |
| `scripts/create-db.ps1` | Crear base de datos | `yarn db:create` |

### 4.2 Scripts `.sh` que ya existen

```
scripts/create-db.sh       # Ya existe — dar permisos: chmod +x
scripts/backup.sh          # Ya existe — dar permisos: chmod +x
scripts/backup-local.sh    # Ya existe — dar permisos: chmod +x
```

```bash
# Dar permisos de ejecución a todos los scripts .sh
find ~/spec-it-mono/scripts -name "*.sh" -exec chmod +x {} \;
```

---

## 5. Dependencia `win-ca` — CRÍTICO

### 5.1 El Problema

El archivo `apps/ecommerce-enterprise/backend/services/payment-service/src/main.ts` importa y usa `win-ca`:

```typescript
import { inject } from 'win-ca';
inject();
```

**`win-ca` es un paquete exclusivo de Windows** que inyecta los certificados CA del almacén de Windows en Node.js. **No existe en Linux** y causará un error de compilación/ejecución.

### 5.2 Solución

Reemplazar la importación de `win-ca` con una solución multiplataforma:

**Opción A — Usar `node:tls` + `NODE_EXTRA_CA_CERTS` (Recomendada)**

```typescript
// ELIMINAR estas líneas:
// import { inject } from 'win-ca';
// inject();

// En su lugar, configurar en Linux:
// export NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
// O agregar al .env:
// NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
```

**Opción B — Guard condicional**

```typescript
// Reemplazar las 2 líneas de win-ca con:
if (process.platform === 'win32') {
  const { inject } = await import('win-ca');
  inject();
}
```

**Opción C — Usar `ssl-root-cas` (multiplataforma)**

```bash
yarn add ssl-root-cas
```

```typescript
import { inject } from 'ssl-root-cas';
inject();
```

### 5.3 También eliminar del package.json

```bash
# Si win-ca está como dependencia directa, removerla:
yarn remove win-ca
```

> **Nota:** Verificar si otros servicios o archivos también importan `win-ca`:
> ```bash
> grep -r "win-ca" ~/spec-it-mono/apps/ ~/spec-it-mono/libs/
> ```

---

## 6. Comandos `SET` en package.json

### 6.1 El Problema

Los scripts en `package.json` usan `SET PORT=3001` que es sintaxis **exclusiva de Windows CMD**:

```json
"ecom:service:product": "SET PORT=3001 && nx serve product-service",
"ecom:service:inventory": "SET PORT=3004 && nx serve inventory-service",
"ecom:service:order": "SET PORT=3002 && nx serve order-service",
"ecom:service:payment": "SET PORT=3003 && nx serve payment-service",
"ecom:service:notification": "SET PORT=3005 && nx serve notification-service"
```

También existe un script con `cmd /k`:

```json
"ecom:services:product-order": "concurrently \"cmd /k \"set PORT=3001 && nx serve product-service\"\" \"cmd /k \"set PORT=3002 && nx serve order-service\"\""
```

### 6.2 Solución — Usar `cross-env`

```bash
yarn add -D cross-env
```

Reemplazar todos los scripts:

```jsonc
// ANTES (Windows):
"ecom:service:product": "SET PORT=3001 && nx serve product-service",

// DESPUÉS (multiplataforma):
"ecom:service:product": "cross-env PORT=3001 nx serve product-service",
```

**Scripts completos actualizados:**

```json
{
  "ecom:service:product": "cross-env PORT=3001 nx serve product-service",
  "ecom:service:inventory": "cross-env PORT=3004 nx serve inventory-service",
  "ecom:service:order": "cross-env PORT=3002 nx serve order-service",
  "ecom:service:payment": "cross-env PORT=3003 nx serve payment-service",
  "ecom:service:notification": "cross-env PORT=3005 nx serve notification-service",
  "ecom:services:product-order": "concurrently \"cross-env PORT=3001 nx serve product-service\" \"cross-env PORT=3002 nx serve order-service\""
}
```

> **Alternativa sin cross-env (solo Linux):** Usar `PORT=3001 nx serve product-service` (sintaxis POSIX nativa).

---

## 7. Redis en Linux

### 7.1 Instalación Nativa

```bash
# Instalar Redis
sudo apt install redis-server -y

# Iniciar y habilitar al arranque
sudo systemctl enable redis-server
sudo systemctl start redis-server

# Verificar
redis-cli ping
# Debe responder: PONG
```

### 7.2 Configuración

```bash
# Editar configuración
sudo nano /etc/redis/redis.conf

# Ajustes recomendados:
# bind 127.0.0.1
# port 6379
# requirepass <tu_password>    # Si usas REDIS_PASSWORD en .env
# appendonly yes               # Persistencia
```

### 7.3 Si usabas Memurai en Windows

En Windows probablemente usabas **Memurai** (alternativa nativa de Redis para Windows). En Linux, Redis es nativo y no necesitas Memurai. Los comandos y configuración son estándar.

### 7.4 Alternativa: Redis vía Docker

```bash
docker run -d \
  --name ecommerce-redis \
  -p 6379:6379 \
  -v redis-data:/data \
  redis:7-alpine \
  redis-server --appendonly yes
```

---

## 8. PostgreSQL en Linux

### 8.1 Instalación

```bash
# Agregar repositorio PostgreSQL 15
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg

sudo apt update
sudo apt install -y postgresql-15 postgresql-client-15

# Iniciar y habilitar
sudo systemctl enable postgresql
sudo systemctl start postgresql
```

### 8.2 Crear Base de Datos y Usuario

```bash
# Entrar como postgres
sudo -u postgres psql

# En el shell de PostgreSQL:
CREATE USER postgres WITH PASSWORD 'tu_password' SUPERUSER;
-- Si el usuario ya existe, solo cambiar password:
ALTER USER postgres WITH PASSWORD 'tu_password';

CREATE DATABASE ecommerce OWNER postgres;
\q
```

### 8.3 Verificar Conexión

```bash
psql -U postgres -d ecommerce -h localhost -p 5432
# Si pide password, usar la configurada arriba
```

### 8.4 Configurar `.env`

```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=tu_password
DB_NAME=ecommerce
```

### 8.5 Ejecutar Migraciones

```bash
# Crear la base de datos (requiere DATABASE_URL)
yarn db:create

# Ver el estado de las migraciones
yarn migration:show

# Ejecutar migraciones (equivalente a yarn db:migrate)
yarn migration:run
```

Los datos iniciales no se cargan con un script: los inserta `SeedModule` (gateway) y `ProductSeedService` (product-service) al arrancar en desarrollo.

---

## 9. Certificados SSL/TLS y Odoo

### 9.1 El Rol de `win-ca`

En Windows, `win-ca` inyectaba los certificados CA del sistema en Node.js. En Linux, Node.js usa los certificados del sistema automáticamente **si están instalados**.

### 9.2 Instalar Certificados CA en Linux

```bash
# Instalar paquete de certificados CA
sudo apt install -y ca-certificates

# Actualizar certificados
sudo update-ca-certificates
```

### 9.3 Para Conexiones HTTPS con EnZona/Odoo

Si `ENZONA_REJECT_UNAUTHORIZED=true`, Node.js validará los certificados SSL. En Linux esto funciona automáticamente con `ca-certificates`.

Si Odoo usa un certificado self-signed:

```bash
# Agregar certificado custom al trust store
sudo cp /ruta/a/tu/certificado.crt /usr/local/share/ca-certificates/
sudo update-ca-certificates
```

O configurar en `.env`:

```env
NODE_EXTRA_CA_CERTS=/ruta/a/tu/certificado.crt
```

### 9.4 Odoo en Linux

Si Odoo corre en Docker (recomendado), no hay cambios necesarios:

```bash
docker compose up -d odoo
# Odoo disponible en http://localhost:8069
```

---

## 10. Docker y Docker Compose

### 10.1 Instalación en Linux

```bash
# Docker Engine
sudo apt install -y docker.io docker-compose-v2

# Agregar usuario al grupo docker (evitar sudo)
sudo usermod -aG docker $USER
newgrp docker

# Verificar
docker --version
docker compose version
```

### 10.2 Los Dockerfiles Ya Son Compatible con Linux

Los Dockerfiles del proyecto ya usan imágenes base Linux (`node:20-alpine`, `nginx:alpine`, `postgres:15-alpine`), por lo que **no requieren cambios**:

| Dockerfile | Imagen Base | Estado |
|---|---|---|
| `backend/Dockerfile` | `node:20-alpine` | ✅ Compatible |
| `backend/services/Dockerfile` | `node:20-alpine` | ✅ Compatible |
| `frontend/Dockerfile` | `node:20-alpine` + `nginx:alpine` | ✅ Compatible |
| `docker-compose.yml` | Varias | ✅ Compatible |

### 10.3 Levantar Infraestructura con Docker Compose

```bash
# Solo infraestructura (PostgreSQL, Redis, Odoo)
docker compose up -d postgres redis odoo

# Todos los servicios (incluidos microservicios)
docker compose up -d

# Ver logs
docker compose logs -f

# Detener
docker compose down
```

### 10.4 Volúmenes Docker en Linux

Los volúmenes Docker en Linux se almacenan en `/var/lib/docker/volumes/`. No hay cambios necesarios respecto a la configuración actual.

---

## 11. Kubernetes (k8s)

### 11.1 Manifiestos Existentes

El proyecto ya tiene manifiestos Kubernetes en `k8s/`:

```
k8s/
├── namespace.yaml
├── configmap.yaml
├── infrastructure.yaml        # PostgreSQL, Redis
├── gateway-deployment.yaml
├── microservices-deployment.yaml
├── frontend-deployment.yaml
└── ingress.yaml
```

### 11.2 Instalar kubectl y minikube (para desarrollo local)

```bash
# kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl

# minikube
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube /usr/local/bin/

# Iniciar cluster
minikube start --driver=docker

# Aplicar manifiestos
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/infrastructure.yaml
kubectl apply -f k8s/microservices-deployment.yaml
kubectl apply -f k8s/gateway-deployment.yaml
kubectl apply -f k8s/frontend-deployment.yaml
kubectl apply -f k8s/ingress.yaml
```

---

## 12. Scripts de Shell (.sh)

### 12.1 Permisos de Ejecución

En Linux, los scripts `.sh` necesitan permisos de ejecución:

```bash
# Dar permisos a todos los scripts .sh del proyecto
find ~/spec-it-mono -name "*.sh" -type f -exec chmod +x {} \;
```

### 12.2 Line Endings (CRLF vs LF)

Si los scripts `.sh` fueron creados/editados en Windows, pueden tener terminaciones de línea CRLF (`\r\n`), lo cual causa errores en Linux:

```bash
# Verificar line endings (si muestra ^M, es CRLF)
file scripts/create-db.sh

# Convertir CRLF a LF (método 1 — dos2unix)
sudo apt install dos2unix
find ~/spec-it-mono -name "*.sh" -type f -exec dos2unix {} \;

# Convertir CRLF a LF (método 2 — sed)
find ~/spec-it-mono -name "*.sh" -type f -exec sed -i 's/\r$//' {} \;
```

### 12.3 Convertir TODO el repositorio a LF

```bash
# Configurar git para normalizar line endings
cd ~/spec-it-mono
git config core.autocrlf input
git config core.eol lf

# Crear/o actualizar .gitattributes
echo "* text=auto eol=lf" > .gitattributes
echo "*.sh text eol=lf" >> .gitattributes
echo "*.bat text eol=crlf" >> .gitattributes
echo "*.ps1 text eol=crlf" >> .gitattributes

# Renormalizar archivos existentes
git rm --cached -r .
git reset --hard
```

---

## 13. Rutas de Archivos y Separadores

### 13.1 El Problema

Windows usa `\` como separador de ruta, Linux usa `/`. En la mayoría del código Node.js/TypeScript, las rutas ya usan `/` porque Node.js lo soporta en ambos sistemas. Sin embargo, hay que verificar:

### 13.2 Verificar Rutas Hardcodeadas

```bash
# Buscar rutas con backslash o referencias a C:\
grep -rn "C:\\\\" ~/spec-it-mono/apps/ ~/spec-it-mono/libs/ --include="*.ts" --include="*.js" --include="*.json"
grep -rn "\\\\\\\\" ~/spec-it-mono/apps/ ~/spec-it-mono/libs/ --include="*.ts" --include="*.js"
```

### 13.3 Usar `path.join()` o `path.resolve()`

Si encuentras rutas hardcodeadas, reemplazar con:

```typescript
// MAL
const filePath = 'apps\\ecommerce-enterprise\\backend\\src\\main.ts';

// BIEN
import { join } from 'path';
const filePath = join('apps', 'ecommerce-enterprise', 'backend', 'src', 'main.ts');
```

### 13.4 TypeORM y data-source.ts

En la raíz sólo quedan `data-source.ts` y `data-source2.ts`; los `migration-*.ts`/`mybackend-data-source.ts` del proyecto `mybackend` fueron eliminados. Las migraciones viven en `src/migrations/` y se ejecutan con los scripts `migration:*`:

```bash
yarn migration:show       # estado de las migraciones
yarn migration:run        # aplicar las pendientes
yarn migration:generate src/migrations/nombre
```

Verificar que esos dos data-sources no contengan rutas Windows:

```bash
grep -n '\\\\' data-source.ts data-source2.ts
```

---

## 14. Permisos de Archivos

### 14.1 Permisos Correctos

```bash
# Los archivos de código fuente deben ser legibles
find ~/spec-it-mono/apps -type f -name "*.ts" -exec chmod 644 {} \;
find ~/spec-it-mono/libs -type f -name "*.ts" -exec chmod 644 {} \;

# Los scripts ejecutables
find ~/spec-it-mono/scripts -type f \( -name "*.sh" -o -name "*.ts" \) -exec chmod +x {} \;

# node_modules NO debe tener permisos excesivos
# (yarn install maneja esto correctamente)
```

### 14.2 Directorios de Logs y Uploads

```bash
# Crear directorios si no existen
mkdir -p ~/spec-it-mono/logs
mkdir -p ~/spec-it-mono/uploads

# Permisos de escritura para el usuario de la app
chmod 755 ~/spec-it-mono/logs
chmod 755 ~/spec-it-mono/uploads
```

---

## 15. Configuración del Frontend

### 15.1 Angular CLI y SSR

Angular y Nx son multiplataforma. No se requieren cambios en el código fuente del frontend.

### 15.2 Proxy de Desarrollo

El archivo `proxy.conf.json` ya usa rutas relativas, es compatible con Linux:

```json
{
  "/api": {
    "target": "http://localhost:3000",
    "secure": false,
    "changeOrigin": true
  }
}
```

### 15.3 Nginx (Producción)

El archivo `nginx.conf` incluido en el frontend ya está configurado correctamente y es compatible con Linux:

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    # ... (ya configurado)
}
```

### 15.4 Tailwind CSS

Tailwind funciona igual en Linux. Verificar que `tailwind.config.js` use rutas correctas:

```bash
# Verificar
cat ~/spec-it-mono/apps/ecommerce-enterprise/frontend/tailwind.config.js
```

---

## 16. Variables de Entorno Completas

### 16.1 Template `.env` para Linux

```env
# ── JWT ───────────────────────────────────────────────────────
# Generar con: openssl rand -base64 64 | tr -d '\n'
JWT_SECRET=<generar_con_openssl>
JWT_REFRESH_SECRET=<generar_con_openssl>

# ── EnZona ────────────────────────────────────────────────────
ENZONA_MOCK=false
ENZONA_MERCHANT_UUID=<tu_uuid>
ENZONA_API_KEY=<tu_api_key>
ENZONA_SECRET=<tu_secret>
ENZONA_USERNAME=<tu_username>
ENZONA_PASSWORD=<tu_password>
SAND_ENZONA_API_KEY=<sandbox_key>
SAND_ENZONA_SECRET=<sandbox_secret>
ENZONA_BASE_URL=https://api.enzona.net
ENZONA_REJECT_UNAUTHORIZED=true
ENZONA_PAYMENT_PATH=/payment/v1.0.0/payments

# ── Transfermovil ─────────────────────────────────────────────
TRANSFERMOVIL_MOCK=true
TRANSFERMOVIL_MERCHANT_UUID=<tu_uuid>
TRANSFERMOVIL_API_KEY=<tu_api_key>
TRANSFERMOVIL_SECRET=<tu_secret>
TRANSFERMOVIL_USERNAME=<tu_username>
TRANSFERMOVIL_PASSWORD=<tu_password>
TRANSFERMOVIL_BASE_URL=https://api.enzona.net
TRANSFERMOVIL_PAYMENT_PATH=/transfermovil/v1.0.0/payments
TRANSFERMOVIL_TERMINAL_ID=12121
TRANSFERMOVIL_REJECT_UNAUTHORIZED=false
TRANSFERMOVIL_SCOPE=enzona_business_payment enzona_business_qr
TRANSFERMOVIL_ACCOUNT_NUMBER=<tu_cuenta>
TRANSFERMOVIL_ACCOUNT Holder=<titular>
TRANSFERMOVIL_BANK=BPA
TRANSFERMOVIL_CURRENCY=CUP
TRANSFERMOVIL_IDENTIFICATION=<tu_identificacion>
TRANSFERMOVIL_ACCOUNT_TYPE=Ahorro

# ── Base de datos ─────────────────────────────────────────────
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=<tu_password_postgres>
DB_NAME=ecommerce

# ── Redis ─────────────────────────────────────────────────────
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# ── Odoo ──────────────────────────────────────────────────────
ODOO_URL=http://localhost:8069
ODOO_DB=odoo
ODOO_USER=<tu_odoo_user>
ODOO_API_KEY=<tu_odoo_api_key>
ODOO_LOCATION_NAME=AL4/Existencias/Estanteria A
ODOO_CURRENCY_ID=1
ODOO_PROVIDER_ID=1
ODOO_PARTNER_ID=1
ODOO_PAYMENT_METHOD_ID=212

# ── SMTP ──────────────────────────────────────────────────────
SMTP_HOST=<tu_smtp_host>
SMTP_PORT=25
SMTP_USER=<tu_smtp_user>
SMTP_PASS=<tu_smtp_pass>
SMTP_FROM=noreply@localhost

# ── Otros ─────────────────────────────────────────────────────
CORS_ORIGINS=http://localhost:4200
PORT=3000
BACKEND_URL=http://localhost:3000
PRODUCT_SERVICE_URL=http://localhost:3001
ORDER_SERVICE_URL=http://localhost:3002
PAYMENT_SERVICE_URL=http://localhost:3003
INVENTORY_SERVICE_URL=http://localhost:3004
NOTIFICATION_SERVICE_URL=http://localhost:3005
HTTP_PROXY=
HTTPS_PROXY=

# ── Linux-specific ────────────────────────────────────────────
NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt

# ── OpenTelemetry ─────────────────────────────────────────────
OTEL_ENABLED=false
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
OTEL_SERVICE_NAME=ecommerce
```

---

## 17. Comandos de Verificación Post-Migración

### 17.1 Verificar Infraestructura

```bash
# PostgreSQL
psql -U postgres -d ecommerce -c "SELECT 1;" && echo "✅ PostgreSQL OK"

# Redis
redis-cli ping && echo "✅ Redis OK"

# Odoo (si corre en Docker)
curl -s http://localhost:8069/web/login | head -1 && echo "✅ Odoo OK"
```

### 17.2 Compilar el Proyecto

```bash
cd ~/spec-it-mono

# Compilar backend (gateway)
yarn ecom:backend:build && echo "✅ Backend OK"

# Compilar frontend
yarn ecom:frontend:build && echo "✅ Frontend OK"
```

### 17.3 Ejecutar Tests

```bash
# Tests del backend
yarn test && echo "✅ Tests OK"

# Tests específicos por servicio
npx nx test product-service
npx nx test order-service
npx nx test payment-service
npx nx test inventory-service
npx nx test notification-service
npx nx test ecommerce-frontend
```

### 17.4 Levantar en Modo Desarrollo

```bash
# Opción 1: Todo junto (gateway + frontend)
yarn dev:all

# Opción 2: Microservicios individualmente (terminales separadas)
yarn ecom:service:product       # Puerto 3001
yarn ecom:service:order         # Puerto 3002
yarn ecom:service:payment       # Puerto 3003
yarn ecom:service:inventory     # Puerto 3004
yarn ecom:service:notification  # Puerto 3005

# Opción 3: Todos los microservicios a la vez
yarn service:all

# Opción 4: Usando Docker Compose
docker compose up -d
```

### 17.5 Verificar Endpoints

```bash
# Health checks
curl http://localhost:3000/health && echo "✅ Gateway OK"
curl http://localhost:3001/health && echo "✅ Product Service OK"
curl http://localhost:3002/health && echo "✅ Order Service OK"
curl http://localhost:3003/health && echo "✅ Payment Service OK"
curl http://localhost:3004/health && echo "✅ Inventory Service OK"
curl http://localhost:3005/health && echo "✅ Notification Service OK"

# Swagger UI
echo "Swagger Gateway: http://localhost:3000/docs"
echo "Swagger Product: http://localhost:3001/docs"
echo "Swagger Payment: http://localhost:3003/docs"

# Frontend
curl http://localhost:4200 | head -5 && echo "✅ Frontend OK"
```

---

## 18. Checklist de Migración

Usar esta lista para verificar que cada paso se ha completado:

### Preparación del Sistema

- [ ] Linux instalado (Ubuntu 22.04+ o Debian 12+ recomendado)
- [ ] Node.js 20 instalado vía nvm
- [ ] Yarn habilitado vía corepack
- [ ] Git configurado con `core.autocrlf=input` y `core.eol=lf`
- [ ] `build-essential` y `python3` instalados (para paquetes nativos)
- [ ] `ca-certificates` instalado y actualizado
- [ ] `dos2unix` instalado

### Infraestructura

- [ ] PostgreSQL 15 instalado y corriendo
- [ ] Base de datos `ecommerce` creada
- [ ] Redis 7 instalado y corriendo
- [ ] Odoo 18 corriendo (Docker o nativo)
- [ ] Docker y Docker Compose instalados (opcional)

### Código del Proyecto

- [ ] Repositorio clonado en Linux
- [ ] `yarn install` ejecutado sin errores
- [ ] **`win-ca` eliminado** de `payment-service/src/main.ts`
- [ ] **`win-ca` eliminado** de `package.json` (dependencias)
- [ ] **`cross-env` instalado** como devDependency
- [ ] **Scripts `SET PORT=` reemplazados** por `cross-env PORT=`
- [ ] Script `cmd /k` reemplazado por versión `cross-env`
- [ ] Line endings convertidos de CRLF a LF
- [ ] `.gitattributes` creado con `* text=auto eol=lf`
- [ ] Permisos de ejecución en scripts `.sh`
- [ ] Rutas Windows hardcodeadas verificadas/eliminadas

### Configuración

- [ ] `.env` creado desde `.env.example`
- [ ] `JWT_SECRET` generado con `openssl rand`
- [ ] `JWT_REFRESH_SECRET` generado con `openssl rand`
- [ ] Credenciales de PostgreSQL configuradas
- [ ] Credenciales de Redis configuradas (si aplica password)
- [ ] Credenciales de Odoo configuradas
- [ ] Credenciales de EnZona configuradas
- [ ] `NODE_EXTRA_CA_CERTS` configurado en `.env`
- [ ] Proxy HTTP/HTTPS verificado o eliminado

### Verificación

- [ ] `yarn ecom:backend:build` compila sin errores
- [ ] `yarn ecom:frontend:build` compila sin errores
- [ ] `yarn test` pasa sin errores
- [ ] `yarn dev:all` levanta gateway + frontend
- [ ] `yarn service:all` levanta los 5 microservicios
- [ ] Health checks responden en todos los puertos (3000-3005)
- [ ] Frontend accesible en `http://localhost:4200`
- [ ] Swagger UI accesible en `http://localhost:3000/docs`
- [ ] Login funcional (JWT funciona)
- [ ] Catálogo de productos carga desde Odoo
- [ ] Flujo de pago (mock) funciona
- [ ] Deducción de stock en Odoo funciona

---

## Resumen de Cambios Críticos

| # | Prioridad | Cambio | Archivo(s) Afectado(s) |
|---|---|---|---|
| 1 | 🔴 CRÍTICO | Eliminar `win-ca` | `payment-service/src/main.ts`, `package.json` |
| 2 | 🔴 CRÍTICO | Reemplazar `SET PORT=` por `cross-env` | `package.json` (5 scripts) |
| 3 | 🟡 ALTO | Convertir CRLF → LF | Todos los archivos `.sh` |
| 4 | 🟡 ALTO | Instalar `cross-env` | `package.json` devDependencies |
| 5 | 🟡 ALTO | Configurar `NODE_EXTRA_CA_CERTS` | `.env` |
| 6 | 🟢 MEDIO | Crear `.gitattributes` con `eol=lf` | Raíz del repositorio |
| 7 | 🟢 MEDIO | Permisos `+x` en scripts `.sh` | `scripts/*.sh` |
| 8 | 🟢 MEDIO | Instalar Redis nativo | Sistema operativo |
| 9 | ⚪ BAJA | Eliminar `.bat` / `.ps1` del repo (opcional) | Archivos Windows-specific |
| 10 | ⚪ BAJA | Verificar rutas con `\` | `data-source*.ts`, `migration*.ts` |

---

> **Última actualización:** 2026-08-10  
> **Proyecto:** spec-it-mono / ecommerce-enterprise  
> **Rama base:** 004-web-user-dashboard
