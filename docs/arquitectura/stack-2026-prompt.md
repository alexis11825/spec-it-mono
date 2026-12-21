# 🚀 Full-Stack Developer Stack 2026 — Prompt Maestro

> **Uso:** Copia este prompt y pégalo en tu asistente de IA favorito. No ejecutar directamente desde aquí.

---

## Prompt

Actúa como un **Senior Full-Stack Architect** con +10 años de experiencia en ecosistemas web modernos. Genera una guía exhaustiva y actualizada al **2026** del stack tecnológico que un desarrollador debería dominar, organizada por capas. Para cada tecnología incluye: versión estable actual (2026), comando de instalación/verificación, y un ejemplo práctico de uso.

### Contexto del desarrollador

- **Backend framework:** NestJS (TypeScript)
- **Frontend framework:** Angular (TypeScript)
- **IDE:** Visual Studio Code
- **Contenedores:** Docker + Docker Compose
- **Base de datos:** PostgreSQL
- **SO principal:** Linux Mint (basado en Ubuntu)
- **Terminal:** Avanzado (Zsh + Oh My Zsh + Tmux)
- **Gestor de paquetes:** pnpm / yarn (monorepos con Nx)

---

## 1. 🐧 Linux Mint — Comandos Esenciales 2026

Genera una referencia completa de comandos organizados por categoría, con **ejemplos reales** para cada uno. Incluye comandos modernos que reemplazan a los clásicos cuando existan (ej: `bat` en lugar de `cat`, `eza` en lugar de `ls`, `zoxide` en lugar de `cd`, `ripgrep` en lugar de `grep`, `fd` en lugar de `find`, `dust` en lugar de `du`, `bottom` en lugar de `top`).

### 1.1 Navegación y archivos (reemplazos modernos)

| Clásico | Moderno (2026) | Ejemplo |
|---------|----------------|---------|
| `ls -la` | `eza -la --icons --git` | Listar con iconos y estado git |
| `cd` | `z` (zoxide) | `z spec-it` navega al proyecto por frecuencia |
| `cat` | `bat` | `bat docker-compose.yml` con syntax highlighting |
| `find` | `fd` | `fd "\.spec\.ts$" apps/` buscar archivos de tests |
| `grep` | `rg` (ripgrep) | `rg "@Injectable" --type ts` buscar decoradores |
| `du -sh` | `dust` | `dust node_modules/` visualizar tamaño directorios |
| `tree` | `tre` / `eza --tree` | `eza --tree --level=3 apps/` |

### 1.2 Gestión de paquetes y sistema

```bash
# Actualización completa del sistema
sudo apt update && sudo apt upgrade -y && sudo apt autoremove -y

# Instalar paquetes esenciales para desarrollo
sudo apt install -y build-essential curl git gnupg2 lsb-release

# Gestión de repositorios PPA
sudo add-apt-repository ppa:deadsnakes/ppa   # Python versiones recientes

# Snap (si aplica en Linux Mint — con precaución)
sudo snap install --classic code

# Flatpak (preferido en Mint)
flatpak install flathub com.visualstudio.code

# Servicio de PostgreSQL
sudo systemctl status postgresql
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Servicio de Docker
sudo usermod -aG docker $USER   # Agregar usuario al grupo docker (sin sudo)
newgrp docker                    # Aplicar sin cerrar sesión

# Ver puertos en uso (reemplazo de netstat)
ss -tlnp                        # Moderno: usa socket statistics
lsof -i :3000                   # ¿Quién usa el puerto 3000?

# Gestión de procesos
pgrep -f "nest start"           # Encontrar PID del proceso NestJS
pkill -f "node.*main.js"        # Matar proceso por patrón

# Monitoreo en tiempo real (reemplazo de top/htop)
btm                              # bottom — moderno y Rust-based
```

### 1.3 Red y conectividad

```bash
# Ver IP local
ip addr show | grep inet

# Test de conectividad moderno
curl -sS https://api.github.com/zen   # Verificar HTTPS con certificados

# DNS lookup
dig +short api.miservidor.com
nslookup api.miservidor.com

# Túneles y proxies
cloudflared tunnel --url http://localhost:3000   # Exponer local con Cloudflare

# Descargar archivos modernos (reemplazo de wget)
curl -fSL https://get.pnpm.io/install.sh | sh -
```

### 1.4 Docker desde Linux Mint

```bash
# Construir y levantar servicios
docker compose up -d --build
docker compose logs -f api-gateway         # Logs en vivo
docker compose exec postgres psql -U admin -d ecommerce

# Limpieza de recursos Docker
docker system prune -af --volumes           # Limpiar todo lo no usado
docker builder prune                         # Limpiar cache de builds

# Monitoreo de contenedores
docker stats                                # CPU/RAM en tiempo real
docker scout cves postgres:16               # Escanear vulnerabilidades (2026)

# Docker con BuildKit (default en 2026)
DOCKER_BUILDKIT=1 docker build -t myapp:latest .
```

---

## 2. 💻 Visual Studio Code — Extensiones y Configuración 2026

### 2.1 Extensiones indispensables (ordenadas por prioridad)

#### ⭐ Productividad y navegación

| Extensión | Propósito | Comando de instalación |
|-----------|-----------|----------------------|
| **GitHub Copilot** | IA pair programming | `code --install-extension GitHub.copilot` |
| **Error Lens** | Muestra errores inline (no panel) | `code --install-extension usernamehw.errorlens` |
| **GitHub Pull Requests** | Gestionar PRs desde VSCode | `code --install-extension GitHub.vscode-pull-request-github` |
| **Project Manager** | Switch rápido entre proyectos | `code --install-extension alefragnani.project-manager` |
| **Todo Tree** | Buscar TODOs/FIXMEs en todo el repo | `code --install-extension Gruntfuggly.todo-tree` |

#### 🎨 Angular

| Extensión | Propósito |
|-----------|-----------|
| **Angular Language Service** | IntelliSense, go-to-definition en templates |
| **Angular Snippets** (John Papa) | Snippets de código Angular |
| **ngx-changelog** | Changelog de migraciones Angular |
| **Angular2 Switcher** | Navegación entre .ts/.html/.scss/.spec |

#### 🐱 NestJS / TypeScript

| Extensión | Propósito |
|-----------|-----------|
| **NestJS Files** | Scaffolding de módulos, servicios, controladores |
| **TypeScript Explorer** | Navegación de tipos avanzada |
| **Import Cost** | Muestra tamaño de imports en bundle |
| **Code Spell Checker** | Detecta typos en código y comentarios |

#### 🐳 Docker y DevOps

| Extensión | Propósito |
|-----------|-----------|
| **Docker** (Microsoft) | Gestión de contenedores y compose |
| **Dev Containers** | Desarrollo dentro de contenedores |
| **YAML** (Red Hat) | Validación de docker-compose, CI/CD |

#### 🗄️ Base de datos

| Extensión | Propósito |
|-----------|-----------|
| **PostgreSQL Explorer** | Conectar y consultar PostgreSQL desde VSCode |
| **SQLTools** | Multi-DB: PostgreSQL, MySQL, SQLite |

#### 🔧 Calidad y formato

| Extensión | Propósito |
|-----------|-----------|
| **ESLint** (Microsoft) | Linting JavaScript/TypeScript |
| **Prettier** | Formato automático al guardar |
| **EditorConfig** | Respetar .editorconfig del repo |
| **SonarLint** | Detección de bugs y vulnerabilidades en tiempo real |

### 2.2 settings.json recomendado (2026)

```jsonc
{
  // --- Editor base ---
  "editor.fontSize": 14,
  "editor.fontFamily": "'JetBrains Mono', 'Fira Code', Consolas, monospace",
  "editor.fontLigatures": true,
  "editor.tabSize": 2,
  "editor.formatOnSave": true,
  "editor.formatOnPaste": false,
  "editor.codeActionsOnSave": {
    "source.organizeImports": "explicit",
    "source.fixAll.eslint": "explicit"
  },
  "editor.minimap.enabled": false,
  "editor.stickyScroll.enabled": true,
  "editor.guides.bracketPairs": "active",
  "editor.inlineSuggest.enabled": true,

  // --- TypeScript / Angular ---
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.preferences.importModuleSpecifier": "non-relative",
  "angular.enable-strict-mode-prompt": false,
  "[angular]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode"
  },

  // --- NestJS ---
  "[typescript]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode"
  },

  // --- Docker ---
  "docker.compose.build": true,
  "docker.compose.up": "-d",

  // --- Terminal ---
  "terminal.integrated.defaultProfile.linux": "zsh",
  "terminal.integrated.fontFamily": "'JetBrains Mono Nerd Font'",
  "terminal.integrated.enableBell": false,

  // --- Git ---
  "git.autofetch": true,
  "git.confirmSync": false,
  "git.enableSmartCommit": true,
  "scm.defaultViewMode": "tree",

  // --- Copilot ---
  "github.copilot.chat.codesearch.enabled": true,
  "github.copilot.editor.enableAutoCompletions": true,

  // --- Rendimiento ---
  "files.exclude": {
    "**/.git": true,
    "**/.nx": true,
    "**/node_modules": true,
    "**/dist": true
  },
  "search.exclude": {
    "**/node_modules": true,
    "**/dist": true,
    "**/.nx": true,
    "**/coverage": true
  },
  "files.watcherExclude": {
    "**/.git/objects/**": true,
    "**/node_modules/**": true,
    "**/dist/**": true
  }
}
```

### 2.3 keybindings.json útiles

```jsonc
[
  { "key": "ctrl+alt+n",     "command": "workbench.action.terminal.new" },
  { "key": "ctrl+`",         "command": "workbench.action.terminal.toggleTerminal" },
  { "key": "ctrl+shift+i",  "command": "editor.action.organizeImports" },
  { "key": "ctrl+alt+f",    "command": "editor.action.formatDocument" },
  { "key": "ctrl+k ctrl+e", "command": "workbench.view.explorer" }
]
```

---

## 3. 🐲 NestJS — Stack Backend 2026

### 3.1 Versión y setup

```bash
# Verificar versión
npx nest info

# Crear proyecto nuevo
npx @nestjs/cli new mi-proyecto --package-manager yarn --skip-git

# En monorepo Nx
nx g @nx/nest:app api-gateway
nx g @nx/nest:lib shared-utils
```

### 3.2 Estructura recomendada (Clean Architecture + CQRS)

```
src/
├── main.ts
├── app.module.ts
├── application/          # Casos de uso (Commands/Queries)
│   └── orders/
│       ├── commands/
│       │   ├── create-order.command.ts
│       │   └── create-order.handler.ts
│       └── queries/
│           ├── get-orders.query.ts
│           └── get-orders.handler.ts
├── domain/               # Entidades y value objects
│   └── orders/
│       ├── order.entity.ts
│       ├── order-item.value-object.ts
│       └── order-status.enum.ts
├── infrastructure/       # Adaptadores externos
│   ├── persistence/     # TypeORM repos
│   ├── messaging/       # Redis pub/sub
│   └── odoo/            # Odoo JSON-RPC client
└── presentation/         # Controllers, DTOs, Guards
    └── orders/
        ├── orders.controller.ts
        ├── dto/
        └── guards/
```

### 3.3 Paquetes clave 2026

```bash
# Core
yarn add @nestjs/core @nestjs/common @nestjs/platform-express

# CQRS
yarn add @nestjs/cqrs

# Base de datos
yarn add @nestjs/typeorm typeorm pg

# Validación
yarn add class-validator class-transformer

# Documentación
yarn add @nestjs/swagger

# Mensajería
yarn add @nestjs/microservices ioredis

# Observabilidad
yarn add @nestjs/otel @opentelemetry/api @opentelemetry/sdk-node

# Seguridad
yarn add @nestjs/passport passport passport-jwt
yarn add @nestjs/throttler   # Rate limiting

# Testing
yarn add -D @nestjs/testing jest
```

### 3.4 Patrón CQRS — Ejemplo completo

```typescript
// create-order.command.ts
export class CreateOrderCommand {
  constructor(
    public readonly userId: string,
    public readonly items: OrderItemDto[],
    public readonly total: number,
  ) {}
}

// create-order.handler.ts
@CommandHandler(CreateOrderCommand)
export class CreateOrderHandler implements ICommandHandler<CreateOrderCommand> {
  constructor(
    private readonly orderRepo: OrderRepository,
    private readonly eventBus: EventBus,
  ) {}

  async execute(cmd: CreateOrderCommand): Promise<string> {
    const order = Order.create(cmd.userId, cmd.items, cmd.total);
    await this.orderRepo.save(order);
    await this.eventBus.publish(new OrderCreatedEvent(order.id));
    return order.id;
  }
}
```

---

## 4. 🅰️ Angular — Stack Frontend 2026

### 4.1 Versión y setup

```bash
# Verificar versión
ng version

# Crear proyecto con SSR
npx @angular/cli new mi-app --style=scss --routing --ssr

# En monorepo Nx
nx g @nx/angular:app ecommerce-frontend --style=scss --routing
```

### 4.2 Signal-based Components (Angular 19+)

```typescript
import { Component, signal, computed, effect } from '@angular/core';
import { inject } from '@angular/core';
import { ProductService } from './product.service';

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [ProductCardComponent],
  template: `
    @for (product of filteredProducts(); track product.id) {
      <app-product-card [product]="product" />
    } @empty {
      <p>No hay productos disponibles</p>
    }
  `,
})
export class ProductListComponent {
  private readonly productService = inject(ProductService);

  readonly searchTerm = signal('');
  readonly products = this.productService.products; // Signal desde servicio

  readonly filteredProducts = computed(() =>
    this.products().filter(p =>
      p.name.toLowerCase().includes(this.searchTerm().toLowerCase())
    )
  );

  constructor() {
    effect(() => {
      console.log(`Buscando: ${this.searchTerm()}, resultados: ${this.filteredProducts().length}`);
    });
  }
}
```

### 4.3 Paquetes clave 2026

```bash
# State management (si Signals no es suficiente)
yarn add @ngrx/store @ngrx/effects @ngrx/signals

# HTTP
# HttpClient con withFetch (Angular 19+)
# provideHttpClient(withFetch())

# Forms
# Reactive Forms con signals (Angular 19+)
# FormBuilder non-deprecated

# UI Components (elegir uno)
yarn add @angular/material          # Material Design
yarn add @primeng/themes           # PrimeNG v18+

# Animaciones
yarn add @angular/animations

# PWA
yarn add @angular/service-worker

# Testing
yarn add -D @angular/testing jest @jest/globals jest-preset-angular
```

### 4.4 Estructura recomendada (Standalone + Signals)

```
src/
├── app/
│   ├── app.component.ts
│   ├── app.config.ts          # provideApplication bootstrap
│   ├── app.routes.ts          # Router con lazy loading
│   ├── core/
│   │   ├── interceptors/      # Auth, Error, Loading
│   │   ├── guards/            # CanActivateFn (funciones, no clases)
│   │   └── services/          # Singleton services
│   ├── features/
│   │   ├── catalog/
│   │   │   ├── product-list.component.ts
│   │   │   ├── product-detail.component.ts
│   │   │   └── product.service.ts
│   │   ├── checkout/
│   │   └── account/
│   ├── shared/
│   │   ├── ui/                # Componentes reutilizables
│   │   ├── pipes/
│   │   └── directives/
│   └── environments/
├── styles/
│   ├── tailwind.css
│   └── variables.css
└── assets/
```

---

## 5. 🐘 PostgreSQL — Comandos y Patrones 2026

### 5.1 Instalación y configuración en Linux Mint

```bash
# Instalar PostgreSQL 17 (o la última estable en 2026)
sudo apt install -y postgresql-17 postgresql-client-17

# Acceder a la consola
sudo -u postgres psql

# Crear usuario y base de datos
CREATE USER ecommerce_admin WITH ENCRYPTED PASSWORD 'secure_password_2026';
CREATE DATABASE ecommerce OWNER ecommerce_admin;
GRANT ALL PRIVILEGES ON DATABASE ecommerce TO ecommerce_admin;

# Habilitar extensiones útiles
\c ecommerce
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";       -- UUID v4 automático
CREATE EXTENSION IF NOT EXISTS "pgcrypto";         -- Encriptación
CREATE EXTENSION IF NOT EXISTS "pg_trgm";           -- Búsqueda fuzzy
CREATE EXTENSION IF NOT EXISTS "unaccent";          -- Búsqueda sin acentos
```

### 5.2 Comandos psql esenciales

```bash
# Desde terminal Linux
psql -U ecommerce_admin -d ecommerce -h localhost -p 5432

# Dentro de psql
\dt                              # Listar tablas
\d+ orders                      # Describir tabla con detalles
\du                              # Listar roles
\df                              # Listar funciones
\di                              # Listar índices
\dx                              # Listar extensiones instaladas
\timing                          # Mostrar tiempo de ejecución
\ef                              # Editar función en editor externo
\watch 5                         # Ejecutar última query cada 5 segundos

# Exportar datos
\copy (SELECT * FROM orders WHERE created_at > '2026-01-01') TO '/tmp/orders.csv' WITH CSV HEADER;

# Migraciones con TypeORM
yarn typeorm migration:generate -d data-source.ts src/migrations/AddOrderStatus
yarn typeorm migration:run -d data-source.ts
yarn typeorm migration:revert -d data-source.ts
```

### 5.3 Queries útiles para desarrollo

```sql
-- Ver conexiones activas
SELECT pid, usename, datname, state, query, query_start
FROM pg_stat_activity
WHERE datname = 'ecommerce';

-- Matar query bloqueante
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid = 12345;

-- Tamaño de tablas
SELECT relname AS tabla,
       pg_size_pretty(pg_total_relation_size(relid)) AS tamaño
FROM pg_stat_user_tables
ORDER BY pg_total_relation_size(relid) DESC
LIMIT 10;

-- Índices no utilizados (candidatos a eliminar)
SELECT schemaname, relname, indexrelname, idx_scan
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;

-- Deadlocks recientes
SELECT * FROM pg_stat_activity WHERE wait_event_type = 'Lock';
```

---

## 6. 🐳 Docker — Patrones 2026

### 6.1 Dockerfile multi-stage para NestJS

```dockerfile
# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json yarn.lock ./
RUN corepack enable && yarn install --frozen-lockfile
COPY . .
RUN yarn build

# Stage 2: Production
FROM node:22-alpine AS runner
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nestjs
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
USER nestjs
EXPOSE 3000
HEALTHCHECK --interval=30s CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1
CMD ["node", "dist/main.js"]
```

### 6.2 docker-compose.yml tipo para monorepo

```yaml
version: "3.9"

services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: ${DB_USER:-admin}
      POSTGRES_PASSWORD: ${DB_PASSWORD:-secret}
      POSTGRES_DB: ${DB_NAME:-ecommerce}
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./scripts/init-db.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U admin -d ecommerce"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes
    volumes:
      - redisdata:/data

  api-gateway:
    build:
      context: .
      dockerfile: apps/api-gateway/Dockerfile
    ports:
      - "3000:3000"
    environment:
      DB_HOST: postgres
      REDIS_HOST: redis
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_started

volumes:
  pgdata:
  redisdata:
```

### 6.3 Comandos Docker 2026

```bash
# BuildKit (habilitado por defecto en Docker 25+)
docker buildx build --load -t myapp:latest .

# Multi-plataforma (ARM64 + AMD64)
docker buildx build --platform linux/amd64,linux/arm64 -t myapp:latest .

# Escaneo de seguridad
docker scout cves myapp:latest
docker scout recommendations myapp:latest

# Docker Compose Watch (2026 — hot reload en contenedores)
docker compose watch   # Usa compose-watch.yaml con sync/restart policies
```

---

## 7. 🧰 Tecnologías Complementarias 2026 (que no mencionaste pero son críticas)

### 7.1 Monorepo — Nx

```bash
# Instalar Nx globalmente
corepack enable && corepack prepare yarn@4 --activate
yarn dlx create-nx-workspace@latest spec-it-mono --preset=apps

# Generar apps y libs
nx g @nx/nest:app api-gateway
nx g @nx/angular:app ecommerce-frontend
nx g @nx/js:lib shared-utils

# Comandos útiles
nx run-many --target=build --all
nx run-many --target=test --all --parallel=4
nx affected --target=test          # Solo tests de archivos cambiados
nx graph                           # Visualizar grafo de dependencias
```

### 7.2 Terminal Avanzada — Zsh + Oh My Zsh + Tmux

```bash
# Instalar Zsh
sudo apt install -y zsh
chsh -s $(which zsh)

# Oh My Zsh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)"

# Plugins esenciales en ~/.zshrc
plugins=(
  git
  zsh-autosuggestions       # Autocompletado basado en historial
  zsh-syntax-highlighting    # Colorear comandos válidos/inválidos
  zoxide                     # cd inteligente con 'z'
  docker                     # Autocompletado de Docker
  kubectl                    # Autocompletado de k8s
  fzf                        # Búsqueda fuzzy
  sudo                       # Doble ESC agrega sudo
  copypath                   # Copiar ruta actual
)

# Tema recomendado
ZSH_THEME="powerlevel10k/powerlevel10k"

# Alias útiles en ~/.zshrc
alias ll='eza -la --icons --git'
alias cat='bat --paging=never'
alias find='fd'
alias grep='rg'
alias du='dust'
alias top='btm'
alias dk='docker'
alias dkcp='docker compose'
alias nxr='nx run'
alias nxa='nx affected'
alias gs='git status'
alias gl='git log --oneline --graph --decorate -15'
alias gco='git checkout'
alias gcm='git commit -m'

# Tmux (multiplexor de terminal)
sudo apt install -y tmux
# Config: ~/.tmux.conf
# Prefix: Ctrl+a (en lugar de Ctrl+b)
# Sesiones: tmux new -s dev | tmux attach -t dev
# Paneles: prefix + | (vertical) / prefix + - (horizontal)
# Ventanas: prefix + c (nueva) / prefix + n (siguiente)
```

### 7.3 Redis — Cache y Mensajería

```bash
# Instalar en Linux Mint
sudo apt install -y redis-server
sudo systemctl enable redis-server

# Verificar
redis-cli ping  # → PONG

# Comandos útiles
redis-cli info memory          # Uso de memoria
redis-cli monitor              # Ver comandos en tiempo real
redis-cli keys "order:*"      # Buscar claves por patrón
redis-cli dbsize              # Cantidad de claves

# En NestJS
yarn add @nestjs/microservices ioredis
```

### 7.4 Git — Flujo y Alias

```bash
# Alias globales útiles
git config --global alias.lg "log --oneline --graph --decorate --all -20"
git config --global alias.st "status --short"
git config --global alias.co checkout
git config --global alias.br branch
git config --global alias.cm "commit -m"
git config --global alias.amend "commit --amend --no-edit"
git config --global alias.unstage "reset HEAD --"
git config --global alias.last "log -1 HEAD --stat"
git config --global alias.contributors "shortlog --summary --numbered"

# Conventional Commits (recomendado)
# feat: add payment confirmation endpoint
# fix: resolve race condition in stock reservation
# refactor: replace .toPromise() with firstValueFrom()
# chore: update dependencies
# docs: add API documentation for orders
# test: add unit tests for inventory sync
```

### 7.5 Observabilidad — OpenTelemetry + Prometheus + Grafana

```bash
# En NestJS
yarn add @nestjs/otel @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node

# Prometheus + Grafana vía Docker
docker compose -f docker-compose.yml up prometheus grafana

# Alertas: alert_rules.yml + alertmanager-config.yml
```

### 7.6 CI/CD — GitHub Actions

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: yarn
      - run: yarn install --frozen-lockfile
      - run: yarn lint
      - run: yarn test
      - run: yarn build
```

### 7.7 Seguridad

```bash
# Auditoría de dependencias
yarn npm audit

# Escaneo de secrets en el repo
yarn dlx gitleaks detect --source .

# Variables de entorno — nunca commitear .env
# Usar .env.example con placeholders vacíos
# En producción: vault o secrets del CI/CD
```

### 7.8 Testing

```bash
# Jest (NestJS backend)
yarn test                    # Unit tests
yarn test --coverage        # Con cobertura
yarn test:e2e               # End-to-end

# Jest (Angular frontend)
nx test ecommerce-frontend
nx test ecommerce-frontend --coverage

# Testcontainers (integración con DB real)
yarn add -D testcontainers @testcontainers/postgresql
```

---

## 8. 📋 Cheat Sheet — Comandos de Un Solo Línea

```bash
# Levantar todo el entorno de desarrollo
docker compose up -d postgres redis && nx run-many --target=serve --projects=api-gateway,ecommerce-frontend --parallel

# Reset completo de base de datos
docker compose down -v && docker compose up -d postgres && sleep 3 && yarn typeorm migration:run -d data-source.ts

# Buscar TODOs en todo el monorepo
rg "TODO|FIXME|HACK" --type ts --glob '!node_modules' --glob '!dist'

# Generar migración desde cambios en entidades
yarn typeorm migration:generate -d data-source.ts src/migrations/UpdateSchema

# Limpiar todo y reinstalar
rm -rf node_modules dist .nx && yarn install && yarn build

# Ver qué procesos usan puertos de desarrollo
ss -tlnp | grep -E '3000|4200|5432|6379'

# Analizar bundle del frontend
npx nx build ecommerce-frontend --stats-json && npx webpack-bundle-analyzer dist/apps/ecommerce-frontend/stats.json
```

---

## 9. 🗓️ Hoja de Ruta de Aprendizaje (si eres nuevo en alguna tecnología)

| Semana | Tecnología | Objetivo |
|--------|-----------|----------|
| 1 | Linux Mint + Terminal | Dominar zsh, tmux, aliases, reemplazos modernos |
| 2 | PostgreSQL + Redis | Queries, migraciones, pub/sub |
| 3 | Docker + Compose | Multi-stage builds, healthchecks, watch |
| 4 | NestJS + CQRS | Handlers, eventos, microservicios |
| 5 | Angular Signals | computed(), effect(), standalone components |
| 6 | Nx Monorepo | Workspace, affected commands, dep graph |
| 7 | CI/CD + Observabilidad | GitHub Actions, OTEL, Prometheus |
| 8 | Integración completa | E2E test del flujo completo |

---

**Fin del Prompt.** Copia desde "Actúa como un Senior Full-Stack Architect..." hasta esta línea y pégalo en tu asistente de IA.
