#!/usr/bin/env bash
# =============================================================================
# migrate-to-linux.sh — Prepara Linux Mint (21.x / 22.x) para el monorepo
# spec-it-mono: Docker Engine + Compose v2, Node 20, Yarn 1, clientes de BD,
# normalización de finales de línea y ajustes del proyecto.
#
# Uso:
#   chmod +x migrate-to-linux.sh
#   ./migrate-to-linux.sh
#   ./migrate-to-linux.sh --check-only      # solo diagnostica, no cambia nada
#   ./migrate-to-linux.sh --help
# =============================================================================
set -Eeuo pipefail

# Corepack no debe quedarse esperando confirmación en modo no interactivo
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

SCRIPT_VERSION="1.0.0"
NODE_MAJOR="20"
NODE_MINOR_MIN="19"
YARN_VERSION="1.22.22"
COMPOSE_MIN="2.24.0"
COMPOSE_K8S_VERSION="v1.31"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_FILE=""

ASSUME_YES=0
CHECK_ONLY=0
APT_UPGRADE=0
DO_DOCKER=1
DO_NODE=1
DO_DB_CLIENTS=1
DO_PUPPETEER=1
DO_K8S=0
DO_OPENVPN=0
DO_YARN_INSTALL=0
DO_SMOKE=0

WARNINGS=()

APT_OPTS=(
  -y -q
  -o Dpkg::Options::=--force-confdef
  -o Dpkg::Options::=--force-confold
  -o DPkg::Lock::Timeout=300
)

# ─────────────────────────────────────────────────────────────
# Utilidades de salida
# ─────────────────────────────────────────────────────────────
hr()    { printf '%s\n' "------------------------------------------------------------"; }
step()  { printf '\n==> %s\n' "$*"; }
ok()    { printf '  [ok]   %s\n' "$*"; }
info()  { printf '  [..]   %s\n' "$*"; }
warn()  { printf '  [!]    %s\n' "$*"; WARNINGS+=("$*"); }
die()   { printf '\n  [x]    %s\n' "$*" >&2; exit 1; }

have()  { command -v "$1" >/dev/null 2>&1; }

trap 'code=$?; printf "\n  [x]    Falló: %s (código %s)\n" "${BASH_COMMAND}" "$code" >&2; if [[ -n "${LOG_FILE}" ]]; then printf "         Log: %s\n" "${LOG_FILE}" >&2; fi; exit "$code"' ERR

usage() {
  cat <<'EOF'
Uso: ./migrate-to-linux.sh [opciones]

Opciones:
  -y, --yes             No preguntar (asume "sí" en las confirmaciones)
      --check-only      Solo diagnostica el entorno, no instala nada
      --upgrade         Ejecutar también "apt-get upgrade" del sistema
      --skip-docker     No instalar Docker
      --skip-node       No instalar Node.js/Yarn
      --skip-db-clients No instalar postgresql-client/redis-tools
      --skip-puppeteer  No instalar dependencias de Chromium (Puppeteer/compodoc)
      --with-k8s        Instalar kubectl y helm
      --with-openvpn    Instalar OpenVPN + plugin de NetworkManager
      --yarn-install    Ejecutar "yarn install --frozen-lockfile"
      --smoke-test      Ejecutar "docker run --rm hello-world" al terminar
      --project-dir RUTA Directorio del proyecto (por defecto: el del script)
  -h, --help            Mostrar esta ayuda

Ejemplos:
  ./migrate-to-linux.sh                      # instalación estándar
  ./migrate-to-linux.sh -y --with-openvpn    # sin preguntas + VPN
  ./migrate-to-linux.sh --check-only         # ¿qué me falta?
EOF
}

# ─────────────────────────────────────────────────────────────
# Utilidades de sistema
# ─────────────────────────────────────────────────────────────
confirm() {
  local prompt="$1" ans=""
  if (( ASSUME_YES == 1 )); then
    return 0
  fi
  if [[ ! -t 0 ]]; then
    warn "Sin terminal interactiva: se asume NO para «${prompt}»"
    return 1
  fi
  read -r -p "$prompt [s/N] " ans || true
  [[ "$ans" =~ ^[sSyY]$ ]]
}

ver_ge() {
  # ver_ge MINIMO INSTALADO  -> 0 si INSTALADO >= MINIMO
  [[ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | head -n1)" == "$1" ]]
}

apt_pkg_installed() { dpkg -s "$1" >/dev/null 2>&1; }

apt_update() {
  if ! $SUDO apt-get update -q; then
    warn "apt-get update devolvió errores; revisa /etc/apt/sources.list.d/"
  fi
}

apt_install() {
  $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install "${APT_OPTS[@]}" "$@" \
    || die "No se pudieron instalar: $*"
}

apt_install_optional() {
  local p
  for p in "$@"; do
    apt_pkg_installed "$p" && continue
    $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install "${APT_OPTS[@]}" \
      --no-install-recommends "$p" >/dev/null 2>&1 || warn "Paquete opcional no instalado: $p"
  done
}

start_logging() {
  mkdir -p "$PROJECT_DIR/logs" 2>/dev/null || true
  if [[ -d "$PROJECT_DIR/logs" ]]; then
    LOG_FILE="$PROJECT_DIR/logs/migrate-to-linux-$(date +%Y%m%d-%H%M%S).log"
    exec > >(tee -a "$LOG_FILE") 2>&1
  fi
}

banner() {
  printf '\n%s\n' "============================================================"
  printf '  Migración a Linux Mint · spec-it-mono · v%s\n' "$SCRIPT_VERSION"
  printf '%s\n\n' "============================================================"
  info "Proyecto: $PROJECT_DIR"
  if [[ -n "$LOG_FILE" ]]; then
    info "Log: $LOG_FILE"
  fi
}

# ─────────────────────────────────────────────────────────────
# .env: generación de secretos y edición de valores
# ─────────────────────────────────────────────────────────────
gen_b64()   { openssl rand -base64 64 | tr -d '\r\n'; }
gen_alnum() { openssl rand -base64 96 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }

set_env_value() {
  local file="$1" key="$2" value="$3" tmp
  tmp="$(mktemp "${file}.XXXXXX")"
  awk -v k="$key" -v v="$value" '
    BEGIN { done = 0 }
    index($0, k"=") == 1 { print k"="v; done = 1; next }
    { print }
    END { if (!done) print k"="v }
  ' "$file" > "$tmp"
  mv "$tmp" "$file"
}

bootstrap_env() {
  local key missing=()
  if [[ ! -f .env ]]; then
    if [[ ! -f .env.example ]]; then
      warn "No hay .env ni .env.example: créalo a mano antes de arrancar Docker"
      return 0
    fi
    cp .env.example .env
    set_env_value .env JWT_SECRET "$(gen_b64)"
    set_env_value .env JWT_REFRESH_SECRET "$(gen_b64)"
    set_env_value .env DB_PASSWORD "$(gen_alnum 24)"
    set_env_value .env SEED_USER_PASSWORD "$(gen_alnum 20)"
    set_env_value .env GRAFANA_ADMIN_PASSWORD "$(gen_alnum 20)"
    ok ".env creado desde .env.example con secretos generados"
    warn "Completa en .env: ODOO_API_KEY, ENZONA_*, SMTP_* y PAYMENT_WEBHOOK_URL"
    return 0
  fi

  ok ".env ya existe (no se modifica)"
  for key in JWT_SECRET JWT_REFRESH_SECRET DB_PASSWORD SEED_USER_PASSWORD; do
    if ! grep -qE "^${key}=.+" .env; then
      missing+=("$key")
    fi
  done
  if (( ${#missing[@]} > 0 )); then
    warn "Faltan valores obligatorios en .env: ${missing[*]} (docker compose fallará)"
  fi
  if ! grep -qE '^ENZONA_MOCK=(true|1)$' .env; then
    if ! grep -qE '^PAYMENT_WEBHOOK_URL=.+' .env; then
      warn "ENZONA_MOCK no es true y PAYMENT_WEBHOOK_URL está vacía: payment-service abortará al arrancar"
    fi
  fi
}

# ─────────────────────────────────────────────────────────────
# Comprobaciones previas
# ─────────────────────────────────────────────────────────────
preflight() {
  step "Comprobaciones previas"

  [[ -f "$PROJECT_DIR/package.json" ]] \
    || die "No se encontró package.json en $PROJECT_DIR. Ejecuta el script desde la raíz del proyecto."
  ok "Raíz del proyecto detectada"

  if [[ -r /etc/os-release ]]; then
    # shellcheck disable=SC1091
    . /etc/os-release
  fi
  OS_ID="${ID:-desconocido}"
  OS_NAME="${PRETTY_NAME:-$OS_ID}"
  case "$OS_ID" in
    linuxmint|ubuntu|debian) ok "Distribución: $OS_NAME" ;;
    *) warn "Distribución no probada ($OS_NAME); el script está pensado para Linux Mint/Ubuntu" ;;
  esac

  ARCH="$(dpkg --print-architecture 2>/dev/null || uname -m)"
  ok "Arquitectura: $ARCH"

  local uid
  uid="$(id -u)"
  if [[ "$uid" -ne 1000 ]]; then
    warn "UID=$uid, pero docker-compose.yml ejecuta los servicios como 1000:1000"
    warn "Si aparecen errores EACCES en odoo/custom-addons o uploads: sudo chown -R 1000:1000 odoo uploads"
  else
    ok "UID 1000 (coincide con docker-compose.yml)"
  fi

  local avail_kb
  avail_kb="$(df -Pk "$PROJECT_DIR" | awk 'NR==2 {print $4}')"
  if [[ -n "$avail_kb" ]]; then
    if (( avail_kb < 10485760 )); then
      warn "Solo $((avail_kb / 1024)) MB libres. Imágenes Docker + node_modules necesitan ~10 GB"
    else
      ok "Espacio libre: ~$((avail_kb / 1024 / 1024)) GB"
    fi
  fi

  local mem_mb swap_mb
  mem_mb="$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
  swap_mb="$(awk '/SwapTotal/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
  if (( mem_mb < 7800 )); then
    warn "RAM: ${mem_mb} MB. Compilar 7 imágenes Nx/Angular puede agotar la memoria"
    if (( swap_mb == 0 )); then
      warn "Sin swap configurada: considera 8 GB de swap antes de 'docker compose build'"
    fi
  else
    ok "RAM: ${mem_mb} MB"
  fi

  if grep -Eq '(vmx|svm)' /proc/cpuinfo; then
    ok "Virtualización por hardware disponible"
  else
    warn "VT-x/AMD-V no detectado en /proc/cpuinfo (afecta al rendimiento, no impide usar Docker)"
  fi

  if curl -fsS -o /dev/null --max-time 15 "https://deb.nodesource.com/setup_${NODE_MAJOR}.x"; then
    ok "Conectividad con deb.nodesource.com"
  else
    warn "Sin acceso a deb.nodesource.com (¿proxy/VPN?). Revisa HTTP_PROXY/HTTPS_PROXY"
  fi
  if curl -fsS -o /dev/null --max-time 15 https://download.docker.com/linux/ubuntu/gpg; then
    ok "Conectividad con download.docker.com"
  else
    warn "Sin acceso a download.docker.com"
  fi
}

# ─────────────────────────────────────────────────────────────
# Node.js + Yarn
# ─────────────────────────────────────────────────────────────
node_version_ok() {
  have node || return 1
  local v major minor
  v="$(node -p 'process.versions.node')"
  major=$((10#${v%%.*}))
  minor=$((10#$(printf '%s' "$v" | cut -d. -f2)))
  if (( major > NODE_MAJOR )); then
    return 0
  fi
  if (( major == NODE_MAJOR && minor >= NODE_MINOR_MIN )); then
    return 0
  fi
  return 1
}

ensure_yarn() {
  if have yarn && [[ "$(yarn --version 2>/dev/null || true)" == 1.* ]]; then
    ok "Yarn $(yarn --version) (rama 1.x, compatible con yarn.lock v1)"
    return 0
  fi

  info "Instalando Yarn ${YARN_VERSION}..."
  $SUDO npm install -g "yarn@${YARN_VERSION}" >/dev/null 2>&1 || true
  hash -r

  if ! [[ "$(yarn --version 2>/dev/null || true)" == 1.* ]]; then
    warn "npm no dejó un yarn 1.x utilizable; probando corepack"
    $SUDO corepack enable --install-directory /usr/local/bin >/dev/null 2>&1 || true
    corepack prepare "yarn@${YARN_VERSION}" --activate >/dev/null 2>&1 || true
    hash -r
  fi

  if [[ "$(yarn --version 2>/dev/null || true)" == 1.* ]]; then
    ok "Yarn $(yarn --version)"
  else
    warn "No se pudo verificar Yarn 1.x; ejecuta a mano: sudo npm install -g yarn@${YARN_VERSION}"
  fi
}

ensure_node() {
  step "Node.js ${NODE_MAJOR}.${NODE_MINOR_MIN}+ y Yarn ${YARN_VERSION}"

  if node_version_ok; then
    ok "Node.js $(node -v)"
  else
    if have node; then
      warn "Node.js $(node -v) no cumple el mínimo ${NODE_MAJOR}.${NODE_MINOR_MIN}"
    fi
    info "Instalando Node.js ${NODE_MAJOR}.x desde NodeSource..."
    curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | $SUDO bash - \
      || die "No se pudo configurar el repositorio de NodeSource"
    apt_install nodejs
    hash -r
    node_version_ok || die "Node.js quedó en $(node -v 2>/dev/null || echo 'ninguna versión')"
  fi

  ensure_yarn
}

# ─────────────────────────────────────────────────────────────
# Docker Engine + Compose v2
# ─────────────────────────────────────────────────────────────
enable_docker_service() {
  info "Habilitando el servicio docker..."
  if ! $SUDO systemctl enable --now docker >/dev/null 2>&1; then
    warn "No se pudo habilitar docker con systemctl; arráncalo a mano: sudo systemctl start docker"
    return 0
  fi
  ok "Servicio docker: $($SUDO systemctl is-active docker 2>/dev/null || echo desconocido)"
}

add_docker_group() {
  local u
  u="${USER:-$(id -un)}"
  if id -nG "$u" | tr ' ' '\n' | grep -qx docker; then
    ok "El usuario $u ya pertenece al grupo docker"
  else
    if $SUDO usermod -aG docker "$u"; then
      warn "Usuario $u añadido al grupo docker: cierra sesión y vuelve a entrar (o ejecuta: newgrp docker)"
    else
      warn "No se pudo añadir $u al grupo docker"
    fi
  fi
}

check_compose_version() {
  local cv
  cv="$(docker compose version --short 2>/dev/null | sed 's/^v//' || true)"
  if [[ -z "$cv" ]]; then
    warn "No se pudo determinar la versión de Docker Compose"
  elif ! ver_ge "$COMPOSE_MIN" "$cv"; then
    warn "Compose $cv < $COMPOSE_MIN: los overrides de staging/producción usan el tag '!override' y fallarán"
  else
    ok "Docker Compose $cv (>= $COMPOSE_MIN)"
  fi
}

ensure_docker() {
  step "Docker Engine + Docker Compose v2"

  if have docker && docker compose version >/dev/null 2>&1; then
    ok "Docker ya instalado: $(docker --version 2>/dev/null)"
    check_compose_version
    enable_docker_service
    add_docker_group
    return 0
  fi

  if apt_pkg_installed docker.io; then
    warn "Detectado 'docker.io' (paquete de Ubuntu), incompatible con docker-ce"
    if confirm "¿Eliminar docker.io/containerd/runc e instalar Docker CE oficial?"; then
      $SUDO apt-get remove -y docker.io containerd runc >/dev/null 2>&1 || true
    else
      warn "Instalación de Docker omitida; instálalo manualmente y repite el script"
      return 0
    fi
  fi

  local distro="ubuntu" codename=""
  if [[ "${OS_ID:-}" == "debian" ]]; then
    distro="debian"
  fi
  codename="${UBUNTU_CODENAME:-${VERSION_CODENAME:-}}"
  if [[ -z "$codename" ]]; then
    die "No se pudo determinar el codename de Ubuntu (/etc/os-release sin UBUNTU_CODENAME)"
  fi

  info "Configurando repositorio oficial de Docker (${distro}/${codename})..."
  $SUDO install -m 0755 -d /etc/apt/keyrings
  if ! curl -fsSL "https://download.docker.com/linux/${distro}/gpg" \
      | $SUDO tee /etc/apt/keyrings/docker.asc >/dev/null; then
    die "No se pudo descargar la clave GPG de Docker (¿VPN/proxy bloqueando download.docker.com?)"
  fi
  $SUDO chmod a+r /etc/apt/keyrings/docker.asc
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/%s %s stable\n' \
    "$ARCH" "$distro" "$codename" \
    | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null

  apt_update
  apt_install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

  ok "Docker instalado: $(docker --version 2>/dev/null)"
  check_compose_version
  enable_docker_service
  add_docker_group
}

# ─────────────────────────────────────────────────────────────
# Extras opcionales
# ─────────────────────────────────────────────────────────────
install_puppeteer_deps() {
  step "Dependencias de Chromium (Puppeteer / mermaid-cli / compodoc)"
  local pkgs=(
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libpango-1.0-0
    libcairo2 fonts-liberation libasound2t64 libasound2
  )
  local p installed=0
  for p in "${pkgs[@]}"; do
    if apt_pkg_installed "$p"; then
      installed=$((installed + 1))
      continue
    fi
    if $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install "${APT_OPTS[@]}" \
        --no-install-recommends "$p" >/dev/null 2>&1; then
      installed=$((installed + 1))
    fi
  done
  ok "Paquetes de Chromium disponibles: ${installed}/${#pkgs[@]}"
}

install_k8s_tools() {
  step "kubectl + helm (opcional)"
  if have kubectl; then
    ok "kubectl ya instalado"
  else
    $SUDO install -m 0755 -d /etc/apt/keyrings
    curl -fsSL "https://pkgs.k8s.io/core:/stable:/${COMPOSE_K8S_VERSION}/deb/Release.key" \
      | $SUDO gpg --batch --yes --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg \
      || warn "No se pudo descargar la clave de pkgs.k8s.io"
    printf 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/%s/deb/ /\n' \
      "$COMPOSE_K8S_VERSION" \
      | $SUDO tee /etc/apt/sources.list.d/kubernetes.list >/dev/null
    apt_update
    apt_install_optional kubectl
  fi

  if have helm; then
    ok "helm ya instalado: $(helm version --short 2>/dev/null || true)"
  else
    info "Instalando helm con el script oficial..."
    if curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash; then
      ok "helm instalado"
    else
      warn "No se pudo instalar helm; descárgalo desde https://helm.sh/docs/intro/install/"
    fi
  fi
}

install_openvpn() {
  step "OpenVPN + plugin de NetworkManager (opcional)"
  apt_install_optional openvpn network-manager-openvpn network-manager-openvpn-gnome
  ok "OpenVPN listo: importa 106.163.99.7.ovpn desde NetworkManager o con 'sudo openvpn --config ...'"
}

# ─────────────────────────────────────────────────────────────
# Ajustes del proyecto
# ─────────────────────────────────────────────────────────────
fix_line_endings() {
  local -a targets=()
  local f converted=0

  while IFS= read -r -d '' f; do
    targets+=("$f")
  done < <(
    find . \
      \( -name node_modules -o -name .git -o -name dist -o -name .nx -o -name .angular -o -name tmp \) -prune -o \
      -type f \( -name '*.sh' -o -name 'Dockerfile*' -o -name '.env' -o -name '.env.*' \
                 -o -name '*.yml' -o -name '*.yaml' \) -print0
  )

  for f in "${targets[@]}"; do
    if grep -qU $'\r' "$f" 2>/dev/null; then
      if have dos2unix; then
        dos2unix -q "$f"
      else
        sed -i 's/\r$//' "$f"
      fi
      converted=$((converted + 1))
    fi
  done

  ok "Finales de línea CRLF→LF: ${converted} archivo(s) convertidos"
}

fix_permissions() {
  local f count=0
  while IFS= read -r -d '' f; do
    chmod +x "$f" 2>/dev/null || true
    count=$((count + 1))
  done < <(
    find . \( -name node_modules -o -name .git -o -name dist -o -name .nx \) -prune -o \
      -type f -name '*.sh' -print0
  )
  ok "Permisos de ejecución aplicados a ${count} script(s) .sh"
}

create_dockerignore() {
  if [[ -f .dockerignore ]]; then
    ok ".dockerignore ya existe"
    return 0
  fi
  cat > .dockerignore <<'EOF'
# Dependencias y artefactos (se generan dentro de la imagen)
node_modules
dist
tmp
.angular
.nx
coverage

# Control de versiones y CI
.git
.github
.gitignore
.gitattributes

# Secretos y datos locales
.env
.env.*
!.env.example
backups
uploads
logs
odoo/custom-addons

# Sistema operativo / logs
.DS_Store
Thumbs.db
*.log
EOF
  ok ".dockerignore creado (evita copiar node_modules y .env al contexto de build)"
}

create_gitattributes() {
  if [[ -f .gitattributes ]]; then
    ok ".gitattributes ya existe"
    return 0
  fi
  cat > .gitattributes <<'EOF'
# Normaliza a LF en el repositorio (evita que reaparezcan los CRLF)
* text=auto eol=lf

# Scripts legacy de Windows
*.bat text eol=crlf
*.ps1 text eol=crlf
*.cmd text eol=crlf

# Binarios
*.png binary
*.jpg binary
*.jpeg binary
*.gif binary
*.ico binary
*.pdf binary
*.xlsx binary
*.zip binary
EOF
  ok ".gitattributes creado (fuerza LF; evita reintroducir CRLF)"
}

fix_project() {
  step "Ajustes del proyecto"
  cd "$PROJECT_DIR"

  fix_line_endings
  fix_permissions
  create_dockerignore
  create_gitattributes

  if [[ -d .git ]] && have git; then
    if git config core.autocrlf input 2>/dev/null; then
      ok "git core.autocrlf=input configurado para este repositorio"
    else
      warn "No se pudo configurar git core.autocrlf"
    fi
  fi

  mkdir -p odoo/custom-addons uploads backups logs
  ok "Directorios listos: odoo/custom-addons, uploads, backups, logs"

  bootstrap_env
}

install_node_deps() {
  step "Dependencias Node (desarrollo local)"
  if ! [[ "$(yarn --version 2>/dev/null || true)" == 1.* ]]; then
    warn "Yarn 1.x no disponible; se omite 'yarn install'"
    return 0
  fi
  info "Ejecutando yarn install --frozen-lockfile (puede tardar varios minutos)..."
  if ( cd "$PROJECT_DIR" && yarn install --frozen-lockfile ); then
    ok "Dependencias instaladas"
  else
    warn "yarn install falló; revisa el log y reinténtalo a mano"
  fi
}

smoke_test() {
  step "Prueba rápida de Docker"
  if docker run --rm hello-world >/dev/null 2>&1; then
    ok "docker run hello-world funciona"
  else
    warn "No se pudo ejecutar 'docker run hello-world' (grupo docker pendiente o sin red)"
  fi
}

# ─────────────────────────────────────────────────────────────
# Resumen
# ─────────────────────────────────────────────────────────────
print_summary() {
  step "Resumen del entorno"
  printf '  %-18s %s\n' "SO"       "${OS_NAME:-desconocido} (${ARCH:-?})"
  printf '  %-18s %s\n' "Kernel"   "$(uname -r)"
  printf '  %-18s %s\n' "Docker"   "$(docker --version 2>/dev/null || echo 'no disponible')"
  printf '  %-18s %s\n' "Compose"  "$(docker compose version --short 2>/dev/null || echo 'no disponible')"
  printf '  %-18s %s\n' "Node.js"  "$(node -v 2>/dev/null || echo 'no disponible')"
  printf '  %-18s %s\n' "Yarn"     "$(yarn --version 2>/dev/null || echo 'no disponible')"
  printf '  %-18s %s\n' "git"      "$(git --version 2>/dev/null || echo 'no disponible')"
  printf '  %-18s %s\n' "psql"     "$(psql --version 2>/dev/null || echo 'no disponible')"
  printf '  %-18s %s\n' "redis-cli" "$(redis-cli --version 2>/dev/null || echo 'no disponible')"

  if have docker && docker info >/dev/null 2>&1; then
    if ( cd "$PROJECT_DIR" && docker compose --env-file .env config -q >/dev/null 2>&1 ); then
      ok "docker compose config válido con .env"
    else
      warn "docker compose config falla: revisa variables obligatorias del .env"
    fi
  else
    warn "El daemon de Docker aún no es accesible: reinicia sesión (grupo docker) y repite la comprobación"
  fi

  if (( ${#WARNINGS[@]} > 0 )); then
    printf '\n  Avisos (%d):\n' "${#WARNINGS[@]}"
    local w
    for w in "${WARNINGS[@]}"; do
      printf '   - %s\n' "$w"
    done
  fi
}

next_steps() {
  printf '\n'
  hr
  printf '  Siguientes pasos\n'
  hr
  printf '  1) Si acabas de entrar al grupo docker: cierra sesión y vuelve a entrar (o: newgrp docker)\n'
  printf '  2) Revisa .env: ODOO_API_KEY, ENZONA_*, SMTP_*, PAYMENT_WEBHOOK_URL\n'
  printf '  3) Levanta el stack:  docker compose up -d --build\n'
  printf '  4) Estado y logs:     docker compose ps ; docker compose logs -f\n'
  printf '  5) Guía completa:     INSTRUCCIONES-MIGRACION.md\n'
  printf '\n'
}

# ─────────────────────────────────────────────────────────────
# Argumentos
# ─────────────────────────────────────────────────────────────
parse_args() {
  while (( $# > 0 )); do
    case "$1" in
      -h|--help)          usage; exit 0 ;;
      -y|--yes)           ASSUME_YES=1 ;;
      --check-only)       CHECK_ONLY=1 ;;
      --upgrade)          APT_UPGRADE=1 ;;
      --skip-docker)      DO_DOCKER=0 ;;
      --skip-node)        DO_NODE=0 ;;
      --skip-db-clients)  DO_DB_CLIENTS=0 ;;
      --skip-puppeteer)   DO_PUPPETEER=0 ;;
      --with-k8s)         DO_K8S=1 ;;
      --with-openvpn)     DO_OPENVPN=1 ;;
      --yarn-install)     DO_YARN_INSTALL=1 ;;
      --smoke-test)       DO_SMOKE=1 ;;
      --project-dir)
        shift
        [[ $# -gt 0 ]] || die "--project-dir necesita una ruta"
        PROJECT_DIR="$(cd "$1" && pwd)" || die "Ruta inválida: $1"
        ;;
      --project-dir=*)
        PROJECT_DIR="$(cd "${1#*=}" && pwd)" || die "Ruta inválida: ${1#*=}"
        ;;
      *) die "Opción desconocida: $1 (usa --help)" ;;
    esac
    shift
  done
}

# ─────────────────────────────────────────────────────────────
# Principal
# ─────────────────────────────────────────────────────────────
main() {
  parse_args "$@"

  if [[ ${EUID} -eq 0 ]]; then
    die "No ejecutes este script como root. Usa tu usuario normal; el script pedirá sudo."
  fi
  SUDO="sudo"
  if (( CHECK_ONLY == 0 )) && ! have sudo; then
    die "Se requiere 'sudo' para instalar paquetes"
  fi

  if (( CHECK_ONLY == 0 )); then
    start_logging
  fi
  banner
  preflight

  if (( CHECK_ONLY == 1 )); then
    step "Diagnóstico (--check-only)"
    local c
    for c in docker node yarn git psql redis-cli dos2unix; do
      if have "$c"; then
        ok "$c disponible"
      else
        warn "$c no encontrado"
      fi
    done
    print_summary
    exit 0
  fi

  apt_update
  if (( APT_UPGRADE == 1 )); then
    info "Actualizando paquetes del sistema (--upgrade)..."
    $SUDO env DEBIAN_FRONTEND=noninteractive apt-get upgrade "${APT_OPTS[@]}" \
      || warn "apt-get upgrade terminó con errores"
  fi

  step "Paquetes base"
  local -a base=(
    build-essential git curl wget ca-certificates gnupg lsb-release
    software-properties-common apt-transport-https unzip zip jq openssl dos2unix
  )
  if (( DO_DB_CLIENTS == 1 )); then
    base+=(postgresql-client redis-tools)
  fi
  apt_install "${base[@]}"
  ok "Paquetes base instalados"

  if (( DO_NODE == 1 )); then
    ensure_node
  fi
  if (( DO_DOCKER == 1 )); then
    ensure_docker
  fi
  if (( DO_PUPPETEER == 1 )); then
    install_puppeteer_deps
  fi
  if (( DO_K8S == 1 )); then
    install_k8s_tools
  fi
  if (( DO_OPENVPN == 1 )); then
    install_openvpn
  fi

  fix_project

  if (( DO_YARN_INSTALL == 1 )); then
    install_node_deps
  fi
  if (( DO_SMOKE == 1 )); then
    smoke_test
  fi

  print_summary
  next_steps
}

main "$@"
