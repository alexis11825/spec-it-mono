# 🏗️ Guía Exhaustiva del Stack Tecnológico 2026
### NestJS + Angular + PostgreSQL + Docker + Nx — Edición Senior Full-Stack Architect

> **Nota de versiones:** Las versiones marcadas como "2026" son proyecciones basadas en los ciclos de release estables de cada tecnología. Verifica siempre con los comandos de verificación incluidos antes de fijar versiones en producción (`package.json`, `Dockerfile`, etc.).

---

## 📑 Índice

1. [Linux Mint — Entorno Base](#1-linux-mint)
2. [Herramientas CLI Modernas (Rust-based)](#2-cli-modernas)
3. [Terminal: Zsh + Oh My Zsh + Tmux](#3-terminal)
4. [Visual Studio Code](#4-vscode)
5. [Node.js y Gestores de Paquetes](#5-nodejs)
6. [NestJS — Backend](#6-nestjs)
7. [Angular — Frontend](#7-angular)
8. [PostgreSQL](#8-postgresql)
9. [Redis](#9-redis)
10. [Docker + Compose](#10-docker)
11. [Nx Monorepo](#11-nx)
12. [Git Avanzado](#12-git)
13. [Testing](#13-testing)
14. [Observabilidad](#14-observabilidad)
15. [CI/CD](#15-cicd)
16. [Seguridad](#16-seguridad)
17. [Cheat Sheet y Roadmap](#17-cheatsheet)

---

## 1. 🐧 Linux Mint — Entorno Base {#1-linux-mint}

### 1.1 Versiones de referencia

| Componente | Versión 2026 | Verificación |
|---|---|---|
| Linux Mint | 22.x "Wilma/segunda" (base Ubuntu 24.04 LTS) | `cat /etc/linuxmint/info` |
| Kernel | 6.8–6.11 HWE | `uname -r` |
| glibc | 2.39 | `ldd --version` |

### 1.2 Instalación inicial del entorno de desarrollo

```bash
# ── Paso 1: Actualización completa ──────────────────────────
sudo apt update && sudo apt upgrade -y && sudo apt autoremove -y
sudo apt full-upgrade -y          # Incluye cambios de dependencias mayores

# ── Paso 2: Toolchain de compilación ────────────────────────
sudo apt install -y build-essential pkg-config autoconf libssl-dev \
  zlib1g-dev libbz2-dev libreadline-dev libsqlite3-dev \
  ca-certificates curl git gnupg2 lsb-release unzip zip xclip

# ── Paso 3: Verificación de hardware (útil para Docker) ─────
lscpu | grep -E 'Model name|Architecture'   # amd64 vs arm64
free -h                                      # RAM disponible
df -h /                                      # Espacio en disco
lsblk                                        # Estructura de discos
```

### 1.3 Gestión de paquetes: apt vs flatpak vs snap

Linux Mint **bloquea snap por defecto** (decisión del equipo de Mint). La jerarquía recomendada:

```bash
# 1º Preferencia: apt (binarios nativos, mejor integración)
sudo apt install -y git

# 2º Preferencia: flatpak (aplicaciones de usuario, sandboxed)
flatpak install flathub com.visualstudio.code
flatpak update                          # Actualizar todos los flatpaks

# 3º Evitar snap si es posible; si es imprescindible:
# sudo rm /etc/apt/preferences.d/nosnap.pref  # Desbloquear snap
# sudo apt install snapd

# Repositorios PPA útiles para desarrolladores
sudo add-apt-repository ppa:git-core/ppa -y        # Git más reciente que el de Ubuntu
sudo add-apt-repository ppa:deadsnakes/ppa -y      # Python alternativo
sudo apt update
```

> ⚠️ **Advertencia VS Code:** La versión Flatpak tiene problemas de permisos con Docker y Dev Containers. Para desarrollo serio, instala el `.deb` oficial desde el sitio de Microsoft: `sudo apt install ./code_*.deb` — se auto-configura el repo apt para actualizaciones.

### 1.4 systemctl — Gestión de servicios

```bash
# ── PostgreSQL ──────────────────────────────────────────
sudo systemctl enable --now postgresql     # Habilitar + iniciar en un paso
sudo systemctl status postgresql           # Estado (q para salir)
systemctl is-active postgresql             # → active (scripteable)
sudo systemctl restart postgresql
sudo pg_lsclusters                          # Ver clusters PG instalados

# ── Docker ──────────────────────────────────────────────
sudo systemctl enable --now docker
sudo usermod -aG docker $USER               # Ejecutar docker sin sudo
newgrp docker                               # Aplicar grupo sin re-login
docker run hello-world                      # Verificación

# ── Diagnóstico de servicios que fallan ─────────────────
systemctl --failed                          # Servidores caídos
journalctl -u postgresql -n 50 --no-pager   # Últimas 50 líneas del log
journalctl -u docker --since "1 hour ago"   # Log filtrado por tiempo

# ── Analizar tiempo de arranque ─────────────────────────
systemd-analyze blame | head -10            # Qué servicios tardan más
```

### 1.5 Procesos y puertos

```bash
# ── Puertos (ss reemplaza a netstat) ────────────────────
ss -tlnp                     # TCP, listening, numérico, procesos
ss -tlnp | grep -E '3000|4200|5432|6379'   # Puertos de desarrollo
sudo lsof -i :3000           # ¿Quién ocupa el puerto 3000?
fuser -k 3000/tcp            # Matar el proceso del puerto (drástico)

# ── Procesos ────────────────────────────────────────────
pgrep -af "nest start"       # -a muestra el comando completo
pkill -f "node.*main.js"     # Matar por patrón (cuidado en prod)
kill -SIGTERM <pid>          # Graceful shutdown (NestJS lo maneja)
kill -SIGKILL <pid>          # Forzado (último recurso)
nice -n 10 npm run build     # Bajar prioridad de builds pesados

# ── Monitoreo de recursos ───────────────────────────────
btm                          # bottom — TUI moderna en Rust
htop                         # Alternativa clásica
free -h && swapon --show     # Memoria y swap
iostat -x 2 3                # I/O de disco (paquete sysstat)
```

### 1.6 Red

```bash
# ── Información de red ──────────────────────────────────
ip -br addr show             # Formato breve (modernísimo)
ip route | head -1           # Gateway por defecto
ss -s                        # Resumen de sockets

# ── Diagnóstico por capas ───────────────────────────────
ping -c 3 8.8.8.8                    # Capa 3: conectividad IP
dig +short api.github.com            # Capa 7: resolución DNS
curl -sS -o /dev/null -w "%{http_code} %{time_total}s\n" https://api.github.com/zen
                                     # Latencia HTTP completa
curl -w "@curl-format.txt" -o /dev/null https://api.miservidor.com  # Timing detallado

# ── Túneles (indispensable para probar webhooks) ────────
cloudflared tunnel --url http://localhost:3000
# → https://random-name.trycloudflare.com (pásalo a Stripe/GitHub webhooks)

# ── Firewall (ufw, activado por defecto en Mint) ────────
sudo ufw status verbose
sudo ufw allow 3000/tcp       # Solo para desarrollo local
```

---

## 2. 🦀 Herramientas CLI Modernas (Rust-based) {#2-cli-modernas}

### 2.1 Tabla maestra de reemplazos

| Clásico | Moderno | Ventaja clave | Instalación |
|---|---|---|---|
| `cat` | `bat` | Syntax highlighting + git gutter + paginación | `sudo apt install bat` |
| `ls` | `eza` | Iconos, estado git, tree integrado | ver abajo |
| `cd` | `zoxide` | Aprendizaje de frecuencia + fuzzy | `sudo apt install zoxide` |
| `grep` | `ripgrep` | 10-50x más rápido, respeta .gitignore | `sudo apt install ripgrep` |
| `find` | `fd` | Sintaxis intuitiva, paralelo | ver abajo |
| `du` | `dust` | Visualización radial de tamaños | ver abajo |
| `top` | `bottom (btm)` | Gráficos en terminal, mouse | ver abajo |
| `diff` | `delta` | Diffs coloreados side-by-side en git | ver abajo |
| `sed` (extracto) | `sd` | Sintaxis regex simple | `cargo install sd` |
| `curl` (JSON) | `xh` / `httpie` | JSON bonito, sesiones | `sudo apt install httpie` |
| `make` | `just` | Justfiles legibles | ver abajo |

> ⚠️ **Naming conflict en Debian/Ubuntu:** el paquete `bat` instala el binario como `batcat`, y `fd` como `fdfind`. Solución con symlinks:

```bash
sudo apt install -y bat ripgrep zoxide
mkdir -p ~/.local/bin
ln -s /usr/bin/batcat ~/.local/bin/bat
ln -s /usr/bin/fdfind ~/.local/bin/fd

# eza, dust, bottom y delta no están en apt → usar cargo o binarios:
sudo apt install -y cargo   # O mejor: instala rustup
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
cargo install eza dust du-dust bottom git-delta fd-find sd just
```

### 2.2 Ejemplos avanzados por herramienta

#### 📄 bat — cat con superpoderes

```bash
bat docker-compose.yml                 # Syntax highlighting por extensión
bat -l yaml .gitignore                 # Forzar lenguaje
bat -r 50:100 src/main.ts              # Solo líneas 50-100
bat src/**/*.service.ts                # Múltiples archivos con cabeceras
bat --diff file.old file.new           # Comparar archivos
git show HEAD~3:package.json | bat -l json   # Pipe desde git con color

# En ~/.bashrc o ~/.zshrc:
export BAT_THEME="OneHalfDark"
export MANPAGER="sh -c 'col -bx | bat -l man -p'"   # man pages coloreadas!
```

#### 📁 eza — ls reinventado

```bash
eza -la --icons --git                  # Listado completo con iconos y estado git
eza --tree --level=3 --git-ignore      # Árbol respetando .gitignore
eza -la --sort=modified --reverse      # Ordenar por modificación (más reciente primero)
eza -lh --group-directories-first      # Directorios primero, tamaños legibles
eza --git --long --header              # Con cabecera de leyenda git
```

#### 🧭 zoxide — cd inteligente

```bash
# Inicialización en ~/.zshrc:
eval "$(zoxide init zsh)"

z spec-it          # Salta al directorio más frecuentemente que coincida
zi projects        # Modo interactivo con fzf
z foo bar          # Coincidencia multi-patrón
```

#### 🔍 ripgrep — búsqueda brutalmente rápida

```bash
rg "@Injectable" --type ts                      # Solo archivos TS
rg "TODO|FIXME" --glob '!node_modules' -n       # Excluir directorios
rg "password" -i -l                             # Case-insensitive, solo archivos
rg "getUserById" -C 3                           # 3 líneas de contexto
rg --files-with-matches "deprecated"            # Archivos que contienen el patrón
rg "signal\(" --stats                           # Con estadísticas de búsqueda
rg -t ts "constructor\(" -A 2 apps/api/src      # Después del match, path específico
rg -l "rxjs" | xargs sed -i 's/rxjs\/operators/rxjs/g'  # Buscar y reemplazar masivo
```

#### 🎯 fd — find humano

```bash
fd "\.spec\.ts$" apps/                    # Todos los tests spec
fd -e json -d 2                           # Archivos .json, profundidad máx 2
fd -H "^\.env"                            # Incluir ocultos (buscar .env)
fd -x bat {}                              # Ejecutar comando por resultado
fd -e ts -X clang-format -i               # Batch: un solo comando con todos
fd -t d node_modules -X rm -rf            # ¡Eliminar todos los node_modules!
```

#### 💾 dust — du visual

```bash
dust node_modules/                  # Qué paquetes comen tu disco
dust -d 3                           # Profundidad máxima 3 niveles
dust -n 20                          # Top 20 entradas
du -sh * | sort -h                  # Alternativa clásica cuando no hay dust
```

---

## 3. 🖥️ Terminal: Zsh + Oh My Zsh + Tmux {#3-terminal}

### 3.1 Instalación completa (script de una pasada)

```bash
#!/usr/bin/env bash
# ~/setup-terminal.sh

# ── Zsh ──────────────────────────────────────────────
sudo apt install -y zsh
chsh -s $(which zsh)

# ── Oh My Zsh ────────────────────────────────────────
sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)" "" --unattended

# ── Plugins externos ─────────────────────────────────
ZSH_CUSTOM="${ZSH_CUSTOM:-$HOME/.oh-my-zsh/custom}"

git clone https://github.com/zsh-users/zsh-autosuggestions   $ZSH_CUSTOM/plugins/zsh-autosuggestions
git clone https://github.com/zsh-users/zsh-syntax-highlighting $ZSH_CUSTOM/plugins/zsh-syntax-highlighting
git clone https://github.com/zsh-users/zsh-completions        $ZSH_CUSTOM/plugins/zsh-completions
git clone --depth=1 https://github.com/romkatv/powerlevel10k.git $ZSH_CUSTOM/themes/powerlevel10k

# ── FZF (búsqueda fuzzy universal) ───────────────────
sudo apt install -y fzf

# ── Tmux ─────────────────────────────────────────────
sudo apt install -y tmux
git clone https://github.com/tmux-plugins/tpm ~/.tmux/plugins/tpm

# ── Nerd Font (requerida para iconos) ────────────────
mkdir -p ~/.local/share/fonts
cd ~/.local/share/fonts
curl -fLO https://github.com/ryanoasis/nerd-fonts/releases/latest/download/JetBrainsMono.tar.xz
tar -xf JetBrainsMono.tar.xz && rm JetBrainsMono.tar.xz
fc-cache -fv
```

### 3.2 ~/.zshrc completo y comentado

```zsh
# ── Powerlevel10k ──────────────────────────────────────
ZSH_THEME="powerlevel10k/powerlevel10k"
[[ ! -f ~/.p10k.zsh ]] || source ~/.p10k.zsh

# ── Plugins ────────────────────────────────────────────
plugins=(
  git                       # Alias: gst, gco, gp, glola...
  docker                    # Autocompletado + alias docker compose
  docker-compose
  kubectl                   # Si usas k8s
  npm                       # Alias npm: npmI, npmD...
  node
  fzf                       # Ctrl+R búsqueda fuzzy en historial
  zsh-autosuggestions       # Sugiere comandos del historial (→ para aceptar)
  zsh-syntax-highlighting   # Verde = válido, rojo = inválido (DEBE ir último)
  sudo                      # Doble ESC antepone sudo
  extract                   # `extract archivo.cualquier_formato`
  copypath                  # copypath → ruta al portapapeles
  copyfile                  # copyfile → contenido del archivo
  history                   # Alias h, hs
  command-not-found         # Sugiere el paquete a instalar
)

source $ZSH/oh-my-zsh.sh

# ── Inicializaciones de herramientas modernas ─────────
eval "$(zoxide init zsh)"                  # z, zi
eval "$(direnv hook zsh)"                  # .envrc automático por directorio (opcional)

# ── Historial optimizado ──────────────────────────────
HISTSIZE=50000
SAVEHIST=50000
HISTFILE=~/.zsh_history
setopt HIST_IGNORE_ALL_DUPS       # Sin duplicados
setopt HIST_REDUIRCE_BLANKS       # HIST_REDUCE_BLANKS — espacios extra
setopt SHARE_HISTORY              # Compartir entre sesiones tmux
setopt CORRECT                    # Corregir typos de comandos

# ── Alias: herramientas modernas ──────────────────────
alias ls='eza --icons --git'
alias ll='eza -la --icons --git'
alias lt='eza --tree --level=2 --icons'
alias cat='bat --paging=never'
alias grep='rg'
alias find='fd'
alias du='dust'
alias top='btm'
alias diff='delta'

# ── Alias: Docker ─────────────────────────────────────
alias dk='docker'
alias dkcp='docker compose'
alias dkup='docker compose up -d'
alias dkdown='docker compose down'
alias dklogs='docker compose logs -f'
alias dkprune='docker system prune -af --volumes'

# ── Alias: Nx / monorepo ──────────────────────────────
alias nxs='nx serve'
alias nxb='nx build'
alias nxt='nx test'
alias nxa='nx affected'
alias nxg='nx graph'

# ── Alias: Git ────────────────────────────────────────
alias gs='git status --short'
alias gl='git log --oneline --graph --decorate -15'
alias gp='git push'
alias gpl='git pull --rebase'
alias gco='git checkout'
alias gcm='git commit -m'
alias gsw='git switch'

# ── Alias: proyectos ──────────────────────────────────
alias dev='docker compose up -d postgres redis && nx run-many --target=serve --projects=api-gateway,ecommerce-frontend --parallel'
alias reset-db='docker compose down -v && docker compose up -d postgres && sleep 3 && yarn typeorm migration:run -d data-source.ts'

# ── Funciones útiles ──────────────────────────────────
mkcd() { mkdir -p "$1" && cd "$1"; }                    # Crear dir y entrar
ports() { ss -tlnp | grep -E "$1"; }                     # ports 3000
gitignore() { curl -sL "https://www.toptal.com/developers/gitignore/api/$1"; }  # gitignore node
serve() { python3 -m http.server ${1:-8080}; }           # Servidor estático rápido
```

### 3.3 ~/.tmux.conf recomendado

```bash
# ── Prefijo: Ctrl+a (ergonómico, estilo screen) ───────
unbind C-b
set -g prefix C-a
bind C-a send-prefix

# ── Mouse habilitado ──────────────────────────────────
set -g mouse on

# ── Índice desde 1 ────────────────────────────────────
set -g base-index 1
setw -g pane-base-index 1

# ── Divisiones intuitivas: | y - ──────────────────────
bind | split-window -h -c "#{pane_current_path}"
bind - split-window -v -c "#{pane_current_path}"
unbind '"'
unbind %

# ── Recarga rápida ────────────────────────────────────
bind r source-file ~/.tmux.conf \; display "Reloaded!"

# ── Navegación de paneles con Alt+flechas ─────────────
bind -n M-Left select-pane -L
bind -n M-Right select-pane -R
bind -n M-Up select-pane -U
bind -n M-Down select-pane -D

# ── Sesiones persistidas (resurrect + continuum) ──────
set -g @plugin 'tmux-plugins/tpm'
set -g @plugin 'tmux-plugins/tmux-resurrect'
set -g @plugin 'tmux-plugins/tmux-continuum'
set -g @continuum-restore 'on'
set -g @resurrect-capture-pane-contents 'on'

run '~/.tmux/plugins/tpm/tpm'
```

**Flujo de trabajo tmux para desarrollo diario:**

```bash
tmux new -s spec-it          # Sesión del proyecto
# Ctrl+a |    → panel vertical: izquierda API (nx serve api-gateway)
#             → derecha: frontend (nx serve ecommerce-frontend)
# Ctrl+a -    → panel horizontal inferior: docker compose logs -f
# Ctrl+a c    → nueva ventana para git/postgres
# Ctrl+a d    → detach (todo sigue corriendo)
tmux attach -t spec-it       # Volver mañana y continuar exactamente donde estabas
```

---

## 4. 💻 Visual Studio Code {#4-vscode}

### 4.1 Instalación nativa (no flatpak) y CLI

```bash
# Instalar desde repo oficial de Microsoft
wget -qO- https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor > packages.microsoft.gpg
sudo install -o root -g root -m 644 packages.microsoft.gpg /etc/apt/trusted.gpg.d/
sudo sh -c 'echo "deb [arch=amd64 signed-by=/etc/apt/trusted.gpg.d/packages.microsoft.gpg] https://packages.microsoft.com/repos/code stable main" > /etc/apt/sources.list.d/vscode.list'
sudo apt update && sudo apt install -y code
```

### 4.2 Script de instalación de extensiones (reproducible)

```bash
#!/usr/bin/env bash
# sync-extensions.sh — versionar en el repo como dotfiles

EXTENSIONS=(
  # ── Productividad ──
  "GitHub.copilot"                          # IA pair programming
  "GitHub.copilot-chat"                     # Chat de Copilot
  "usernamehw.errorlens"                    # Errores inline
  "GitHub.vscode-pull-request-github"       # PRs desde el editor
  "alefragnani.project-manager"             # Switch de proyectos
  "Gruntfuggly.todo-tree"                   # Árbol de TODOs/FIXMEs
  "eamodio.gitlens"                         # Superpoderes Git (blame inline)
  "mhutchie.git-graph"                      # Grafo visual de commits

  # ── Angular ──
  "Angular.ng-template"                     # Language Service (OFICIAL, imprescindible)
  "johnpapa.Angular2"                       # Snippets
  "natewallace.angular2-inline"             # Templates inline con color

  # ── TypeScript / NestJS ──
  "dbaeumer.vscode-eslint"                  # ESLint oficial
  "esbenp.prettier-vscode"                  # Formato
  "firsttris.vscode-jest-runner"            # Ejecutar tests con click
  "wix.vscode-import-cost"                  # Tamaño de imports
  "streetsidesoftware.code-spell-checker"   # Typos

  # ── Docker / DevOps ──
  "ms-azuretools.vscode-docker"             # Gestión contenedores
  "ms-vscode-remote.remote-containers"      # Dev Containers
  "redhat.vscode-yaml"                      # Validación YAML/compose/CI
  "ms-kubernetes-tools.vscode-kubernetes-tools"

  # ── Base de datos ──
  "ckolkman.vscode-postgres"                # Cliente PostgreSQL
  "mtxr.sqltools"                           # Multi-DB + drivers

  # ── Calidad / Seguridad ──
  "SonarSource.sonarlint-vscode"            # Bugs/vulnerabilidades en tiempo real
  "EditorConfig.EditorConfig"               # Respetar .editorconfig
  "christian-kohler.path-intellisense"      # Autocompletar rutas
  "VisualStudioExptTeam.vscodeintellicode"  # IntelliSense mejorado

  # ── Markdown / Docs ──
  "yzhang.markdown-all-in-one"
  "shd101wyy.markdown-preview-enhanced"
)

for ext in "${EXTENSIONS[@]}"; do
  code --install-extension "$ext"
done
```

### 4.3 settings.json completo (comentado)

```jsonc
{
  // ══════════ EDITOR BASE ══════════
  "editor.fontSize": 14,
  "editor.fontFamily": "'JetBrains Mono Nerd Font', 'Fira Code', Consolas, monospace",
  "editor.fontLigatures": true,                      // => !== ->>
  "editor.tabSize": 2,
  "editor.insertSpaces": true,
  "editor.formatOnSave": true,
  "editor.formatOnPaste": false,                     // true molesta al pegar snippets
  "editor.codeActionsOnSave": {
    "source.organizeImports": "explicit",            // Limpia imports al guardar
    "source.fixAll.eslint": "explicit"               // Fixes automáticos de ESLint
  },
  "editor.minimap.enabled": false,                   // Menos ruido visual
  "editor.stickyScroll.enabled": true,               // Contexto de clase/función flotante
  "editor.guides.bracketPairs": "active",            // Colorea pares de brackets
  "editor.bracketPairColorization.enabled": true,
  "editor.renderWhitespace": "boundary",             // Solo espacios problemáticos
  "editor.cursorSmoothCaretAnimation": "on",
  "editor.smoothScrolling": true,
  "editor.linkedEditing": true,                      // Renombra tag HTML de par
  "editor.acceptSuggestionOnEnter": "smart",
  "editor.inlineSuggest.enabled": true,              // Copilot ghost text

  // ══════════ TYPESCRIPT / ANGULAR ══════════
  "typescript.tsdk": "node_modules/typescript/lib",  // Versión TS del proyecto
  "typescript.preferences.importModuleSpecifier": "non-relative",
  "typescript.preferences.quoteStyle": "single",
  "typescript.updateImportsOnFileMove.enabled": "always",
  "typescript.inlayHints.parameterNames.enabled": "literals",
  "typescript.inlayHints.functionLikeReturnTypes.enabled": true,
  "angular.enable-strict-mode-prompt": false,
  "angular.trace.server": "off",

  // ══════════ FORMATO POR LENGUAJE ══════════
  "[typescript]":    { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[angular]":       { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[typescriptreact]": { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[json]":          { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[jsonc]":         { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[yaml]":          { "editor.defaultFormatter": "redhat.vscode-yaml" },
  "[markdown]":      { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[dockerfile]":    { "editor.defaultFormatter": "ms-azuretools.vscode-docker" },
  "[sql]":           { "editor.defaultFormatter": "mtxr.sqltools" },

  // ══════════ FILES / EXCLUSIONS (rendimiento en monorepos Nx) ══════════
  "files.exclude": {
    "**/.git": true,
    "**/.nx": true,
    "**/node_modules": true,
    "**/dist": true,
    "**/.angular": true,
    "**/coverage": true
  },
  "search.exclude": {
    "**/node_modules": true,
    "**/dist": true,
    "**/.nx": true,
    "**/.angular": true,
    "**/coverage": true,
    "**/yarn.lock": true,
    "**/package-lock.json": true
  },
  "files.watcherExclude": {
    "**/.git/objects/**": true,
    "**/node_modules/**": true,
    "**/dist/**": true,
    "**/.nx/**": true
  },
  "files.associations": {
    "*.dockerignore": "dockerfile",
    ".env.example": "properties"
  },

  // ══════════ TERMINAL ══════════
  "terminal.integrated.defaultProfile.linux": "zsh",
  "terminal.integrated.profiles.linux": {
    "zsh": { "path": "/usr/bin/zsh", "args": ["-l"] }
  },
  "terminal.integrated.fontFamily": "'JetBrains Mono Nerd Font'",
  "terminal.integrated.fontSize": 13,
  "terminal.integrated.copyOnSelection": true,
  "terminal.integrated.enableBell": false,
  "terminal.integrated.gpuAcceleration": "on",

  // ══════════ GIT ══════════
  "git.autofetch": true,
  "git.confirmSync": false,
  "git.enableSmartCommit": true,               // stage-all al commit sin cambios staged
  "git.openRepositoryInParentFolders": "always",
  "scm.defaultViewMode": "tree",
  "gitlens.currentLine.enabled": true,
  "gitlens.codeLens.enabled": false,           // Menos ruido; blame solo en hover

  // ══════════ DOCKER ══════════
  "docker.compose.build": true,
  "docker.compose.up": "-d",
  "docker.files.exclude": ["**/node_modules/**", "**/.nx/**"],

  // ══════════ TESTING (Jest) ══════════
  "testing.automaticallyOpenPeekView": "never",
  "jest.autoRun": { "watch": false, "onSave": "test-file" },

  // ══════════ IA / COPILOT ══════════
  "github.copilot.editor.enableAutoCompletions": true,
  "github.copilot.chat.codesearch.enabled": true,
  "chat.commandCenter.enabled": false,         // Limpia la barra de título
  "github.copilot.enable": {
    "*": true,
    "markdown": false                          // No sugerir en prosa
  },

  // ══════════ VENTANA / UX ══════════
  "workbench.iconTheme": "material-icon-theme",
  "workbench.colorTheme": "One Dark Pro",
  "workbench.startupEditor": "none",
  "window.titleBarStyle": "custom",
  "explorer.compactFolders": false,            // Carpetas no compactadas
  "explorer.confirmDelete": false,
  "breadcrumbs.enabled": true,
  "zenMode.centerLayout": true
}
```

### 4.4 keybindings.json de productividad

```jsonc
[
  // ── Terminal ──
  { "key": "ctrl+`",       "command": "workbench.action.terminal.toggleTerminal" },
  { "key": "ctrl+alt+n",   "command": "workbench.action.terminal.new" },
  { "key": "alt+1",        "command": "workbench.action.terminal.focusAtIndex1" },

  // ── Código ──
  { "key": "ctrl+shift+i", "command": "editor.action.organizeImports" },
  { "key": "ctrl+alt+f",   "command": "editor.action.formatDocument" },
  { "key": "f8",           "command": "editor.action.marker.next" },          // Siguiente error
  { "key": "shift+f8",     "command": "editor.action.marker.prev" },
  { "key": "ctrl+shift+o", "command": "workbench.action.gotoSymbol" },        // Símbolos del archivo
  { "key": "ctrl+t",       "command": "workbench.action.showAllSymbols" },   // Símbolos del workspace

  // ── Git ──
  { "key": "ctrl+shift+g", "command": "workbench.view.scm" },
  { "key": "alt+g alt+b",  "command": "gitlens.toggleFileBlame" },

  // ── Navegación ──
  { "key": "alt+left",     "command": "workbench.action.navigateBack" },     // Como en IDEs JetBrains
  { "key": "alt+right",    "command": "workbench.action.navigateForward" },

  // ── Testing ──
  { "key": "ctrl+alt+t",   "command": "testing.runCurrentFile" }
]
```

### 4.5 .vscode/extensions.json y launch.json (versionables en el repo)

```jsonc
// .vscode/extensions.json — Recomendaciones que VS Code sugiere al equipo
{
  "recommendations": [
    "Angular.ng-template",
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "ms-azuretools.vscode-docker",
    "EditorConfig.EditorConfig"
  ]
}
```

```jsonc
// .vscode/launch.json — Debug de NestJS y Angular en el monorepo
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug NestJS (api-gateway)",
      "type": "node",
      "request": "launch",
      "runtimeExecutable": "yarn",
      "runtimeArgs": ["nx", "serve", "api-gateway"],
      "console": "integratedTerminal",
      "serverReadyAction": {
        "pattern": "listening on (https?://\\S+)",
        "uriFormat": "%s",
        "action": "openExternally"
      }
    },
    {
      "name": "Debug Angular (Chrome)",
      "type": "chrome",
      "request": "launch",
      "url": "http://localhost:4200",
      "webRoot": "${workspaceFolder}/apps/ecommerce-frontend/src"
    },
    {
      "name": "Attach a Jest (tests corriendo)",
      "type": "node",
      "request": "attach",
      "port": 9229,
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

---

## 5. ⚙️ Node.js y Gestores de Paquetes {#5-nodejs}

### 5.1 Versiones 2026 y LTS

| Herramienta | Versión | Estado |
|---|---|---|
| Node.js | **22 LTS "Jod"** (LTS hasta abril 2027) / 24 Current | Usa 22 LTS |
| pnpm | 9.x / 10.x | Recomendado para monorepos por velocidad |
| Yarn | 4.x (Berry) vía corepack | Alternativa válida |
| TypeScript | 5.7+ | Estable |

```bash
# ── Instalar Node 22 vía nvm (gestor de versiones, imprescindible) ──
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
source ~/.zshrc
nvm install 22
nvm use 22 && nvm alias default 22
node --version    # v22.x.x
npm --version

# ── Corepack: habilita yarn/pnpm sin instalaciones globales ──
corepack enable
corepack prepare yarn@stable --activate    # yarn 4.x
yarn --version

# ── pnpm (alternativa) ──
curl -fSL https://get.pnpm.io/install.sh | sh -
pnpm --version
```

### 5.2 Decisión: pnpm vs yarn en monorepos Nx (2026)

| Criterio | pnpm | Yarn 4 |
|---|---|---|
| Velocidad de install | 🏆 Más rápido (store de hard-links) | Rápido |
| Espacio en disco | 🏆 Content-addressable store | P2P cache |
| Soporte Nx | Excelente | Excelente |
| Workspace protocol | `workspace:*` | `workspace:^` |
| Plug'n'Play (PnP) | No (usa node-linker) | Sí (opcional; evítalo con NestJS) |

**Recomendación 2026:** pnpm para monorepos grandes (ahorro real de disco con múltiples apps), Yarn 4 si el equipo ya lo domina. **Evita Yarn PnP** con NestJS/Jest — usa `nodeLinker: node-modules` en `.yarnrc.yml`.

```yaml
# .yarnrc.yml (si eliges Yarn 4)
nodeLinker: node-modules
enableGlobalCache: true
```

```toml
# .npmrc (si eliges pnpm)
shamefully-hoist=false
strict-peer-dependencies=false
auto-install-peers=true
```

---

## 6. 🐲 NestJS — Backend con Clean Architecture {#6-nestjs}

### 6.1 Setup y verificación

```bash
# NestJS 11.x en 2026
npx @nestjs/cli new mi-proyecto --package-manager pnpm --strict
cd mi-proyecto

npx nest info           # Versión de CLI, platform y dependencias
npx nest --version

# Estructura de proyecto standalone
npx g resource orders   # CRUD completo: controller + service + dto + entity + tests
npx g guard auth        # Guards
npx g interceptor logging
npx g filter http-exception
npx g middleware correlation-id
```

### 6.2 Paquetes clave (comando único)

```bash
# ── Core + validación + docs ──
pnpm add @nestjs/config class-validator class-transformer @nestjs/swagger

# ── CQRS + event sourcing ligero ──
pnpm add @nestjs/cqrs

# ── Persistencia: TypeORM + pg ──
pnpm add @nestjs/typeorm typeorm pg

# ── (Alternativa 2026 en ascenso: Prisma / Drizzle) ──
# pnpm add prisma @prisma/client         # Drizzle es más ligero y SQL-first

# ── Seguridad ──
pnpm add @nestjs/passport passport passport-jwt @nestjs/throttler helmet

# ── Mensajería / microservicios ──
pnpm add @nestjs/microservices ioredis

# ── Observabilidad ──
pnpm add @nestjs/otel @opentelemetry/api @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node
pnpm add nestjs-pino pino pino-pretty       # Logging estructurado JSON

# ── Testing ──
pnpm add -D @nestjs/testing jest @types/jest supertest
```

### 6.3 Arquitectura Clean + CQRS — estructura completa

```
src/
├── main.ts                        # Bootstrap: helmet, cors, validation pipe, swagger
├── app.module.ts                  # Solo importa módulos de feature
│
├── domain/                        # ══ NÚCLEO: sin dependencias externas ══
│   ├── orders/
│   │   ├── order.entity.ts        # Entidad con invariantes de negocio
│   │   ├── order-item.vo.ts       # Value Objects (inmutables)
│   │   ├── order-status.enum.ts
│   │   ├── order.repository.ts    # INTERFAZ (puerto) — no implementación
│   │   └── events/
│   │       ├── order-created.event.ts
│   │       └── order-cancelled.event.ts
│   └── shared/
│       ├── aggregate-root.ts      # Base para event sourcing
│       └── domain-error.ts        # Errores de dominio tipados
│
├── application/                   # ══ CASOS DE USO (CQRS) ══
│   └── orders/
│       ├── commands/
│       │   ├── create-order.command.ts
│       │   ├── create-order.handler.ts
│       │   └── cancel-order.{command,handler}.ts
│       ├── queries/
│       │   ├── get-orders.query.ts
│       │   └── get-orders.handler.ts
│       └── sagas/
│           └── order-sagas.ts     # Reacción a eventos (procesos largos)
│
├── infrastructure/                # ══ ADAPTADORES (detalle técnico) ══
│   ├── persistence/
│   │   ├── typeorm/
│   │   │   ├── order.orm-entity.ts        # Entidad TypeORM (no confundir con domain)
│   │   │   ├── typeorm-order.repository.ts # Implementa OrderRepository del dominio
│   │   │   └── mappers/order.mapper.ts    # Domain ↔ ORM
│   │   └── data-source.ts
│   ├── cache/
│   │   └── redis-cache.service.ts
│   └── messaging/
│       └── redis-publisher.ts
│
├── presentation/                  # ══ API HTTP (traducción) ══
│   └── orders/
│       ├── orders.controller.ts
│       ├── orders.module.ts       # Registra command/query handlers
│       └── dto/
│           ├── create-order.dto.ts
│           └── order-response.dto.ts
│
└── common/                        # Cross-cutting
    ├── decorators/
    ├── filters/
    ├── interceptors/
    └── guards/
```

### 6.4 Ejemplo completo: Command → Handler → Event → Saga

```typescript
// ════════════════════════════════════════════════════════
// domain/orders/order.entity.ts — Entidad con invariantes
// ════════════════════════════════════════════════════════
import { OrderItem } from './order-item.vo';
import { OrderStatus } from './order-status.enum';
import { randomUUID } from 'crypto';

export class Order {
  private constructor(
    public readonly id: string,
    public readonly userId: string,
    private _items: OrderItem[],
    private _status: OrderStatus,
    private readonly _createdAt: Date,
  ) {}

  static create(userId: string, items: OrderItem[]): Order {
    if (items.length === 0) {
      throw new EmptyOrderError();           // Invariante protegida en dominio
    }
    return new Order(randomUUID(), userId, items, OrderStatus.PENDING, new Date());
  }

  get total(): number {
    return this._items.reduce((sum, i) => sum + i.subtotal, 0);
  }

  cancel(): void {
    if (this._status !== OrderStatus.PENDING) {
      throw new OrderNotCancellableError(this._status);
    }
    this._status = OrderStatus.CANCELLED;
  }
}

// ════════════════════════════════════════════════════════
// application/orders/commands/create-order.handler.ts
// ════════════════════════════════════════════════════════
import { CommandHandler, EventPublisher, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { OrderRepository } from '../../../domain/orders/order.repository';

@CommandHandler(CreateOrderCommand)
export class CreateOrderHandler implements ICommandHandler<CreateOrderCommand, string> {
  constructor(
    @Inject('ORDER_REPOSITORY') private readonly orderRepo: OrderRepository,
    private readonly publisher: EventPublisher,   // Permite que la entidad emita eventos
  ) {}

  async execute(cmd: CreateOrderCommand): Promise<string> {
    const order = this.publisher.mergeObjectContext(
      Order.create(cmd.userId, cmd.items),
    );
    await this.orderRepo.save(order);
    order.commit();   // Dispara OrderCreatedEvent → Sagas/listeners
    return order.id;
  }
}

// ════════════════════════════════════════════════════════
// application/orders/sagas/order.sagas.ts — Proceso reactivo
// ════════════════════════════════════════════════════════
import { Injectable } from '@nestjs/common';
import { IEventHandler } from '@nestjs/cqrs';
import { delay, filter } from 'rxjs/operators';
import { OrderCreatedEvent } from '../../../domain/orders/events/order-created.event';

@Injectable()
export class OrderSagas {
  // Cuando se crea una orden, tras 30 min sin pago → cancelar
  autoCancelUnpaidOrders = (events$: any) =>
    events$.pipe(
      filter((e: any) => e instanceof OrderCreatedEvent),
      delay(30 * 60 * 1000),
      map((e: OrderCreatedEvent) => new CancelOrderCommand(e.orderId, 'TIMEOUT')),
    );
}
```

### 6.5 main.ts de producción

```typescript
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // ── Seguridad ──
  app.use(helmet());
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true });

  // ── Validación global de DTOs ──
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,             // Elimina props no declaradas
      forbidNonWhitelisted: true,  // 400 si envían props extra
      transform: true,             // DTOs tipados con class-transformer
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ── Versionado de API ──
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // ── Swagger solo en dev/staging ──
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Ecommerce API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  // ── Graceful shutdown (crítico en Docker/k8s) ──
  app.enableShutdownHooks();

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
bootstrap();
```

### 6.6 Test de un Command Handler

```typescript
import { Test } from '@nestjs/testing';
import { EventPublisher } from '@nestjs/cqrs';

describe('CreateOrderHandler', () => {
  let handler: CreateOrderHandler;
  let repo: jest.Mocked<OrderRepository>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        CreateOrderHandler,
        { provide: 'ORDER_REPOSITORY', useValue: { save: jest.fn() } },
        { provide: EventPublisher, useValue: { mergeObjectContext: (o) => o } },
      ],
    }).compile();

    handler = moduleRef.get(CreateOrderHandler);
    repo = moduleRef.get('ORDER_REPOSITORY');
  });

  it('crea una orden válida y la persiste', async () => {
    const id = await handler.execute(
      new CreateOrderCommand('user-1', [OrderItem.create('sku-1', 2, 10)]),
    );
    expect(id).toBeDefined();
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it('rechaza órdenes sin items', async () => {
    await expect(handler.execute(new CreateOrderCommand('user-1', [])))
      .rejects.toThrow(EmptyOrderError);
  });
});
```

---

## 7. 🅰️ Angular — Frontend con Signals {#7-angular}

### 7.1 Setup

```bash
# Angular 20/21 en 2026 — zoneless por defecto en proyectos nuevos
npx @angular/cli new mi-app --style=scss --ssr --zoneless
cd mi-app
ng version
```

### 7.2 Conceptos clave de Angular moderno (checklist de migración mental)

| Concepto legacy | Enfoque 2026 | Notas |
|---|---|---|
| `NgModule` | **Standalone components** | `standalone: true` es el default; ya no se declara en módulos |
| Zone.js | **Zoneless change detection** | `provideZonelessChangeDetection()` |
| `HttpClient` en módulo | `provideHttpClient(withFetch())` | Fetch API nativa, más eficiente |
| Observables para estado local | **Signals**: `signal()`, `computed()`, `effect()` | Estado reactivo granular |
| `*ngFor/*ngIf` | **Control flow nativo**: `@for`, `@if`, `@switch` | Mejores type-checks, `track` obligatorio |
| Guards clase | **Guards funcionales**: `CanActivateFn` | `inject()` dentro de funciones |
| Resolvers clase | `ResolveFn` funcional | Igual |
| `environment.ts` | **`ng serve` con proxy + `.env`-style** (v20+) | Nueva API de environments |

### 7.3 Componente completo: catálogo con búsqueda (Signals + control flow)

```typescript
// features/catalog/product-list.component.ts
import { Component, signal, computed, inject, viewChild } from '@angular/core';
import { ProductService } from './product.service';
import { CurrencyPipe } from '@angular/common';
import { ProductCardComponent } from '../../shared/ui/product-card.component';

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [ProductCardComponent, CurrencyPipe],
  template: `
    <input
      #searchBox
      type="search"
      placeholder="Buscar productos..."
      (input)="searchTerm.set(searchBox.value)"
    />

    @if (isLoading()) {
      <p>Cargando…</p>
    } @else if (error()) {
      <p class="error">⚠️ {{ error() }}</p>
    } @else {
      @for (product of filteredProducts(); track product.id) {
        <app-product-card [product]="product" />
      } @empty {
        <p>No hay productos para "{{ searchTerm() }}"</p>
      }
    }
  `,
})
export class ProductListComponent {
  private readonly productService = inject(ProductService);

  // ── Signals de estado ──
  readonly searchTerm = signal('');
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);

  readonly products = this.productService.products;   // Signal<Resource> del servicio

  // ── Derivado: se recalcula SOLO si cambia products o searchTerm ──
  readonly filteredProducts = computed(() => {
    const term = this.searchTerm().toLowerCase().trim();
    if (!term) return this.products();
    return this.products().filter(p =>
      p.name.toLowerCase().includes(term) ||
      p.category.toLowerCase().includes(term),
    );
  });

  constructor() {
    this.load();
  }

  async load(): Promise<void> {
    this.isLoading.set(true);
    this.error.set(null);
    try {
      await this.productService.loadProducts();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Error desconocido');
    } finally {
      this.isLoading.set(false);
    }
  }
}
```

### 7.4 Servicio con Signals + HttpClient

```typescript
// features/catalog/product.service.ts
import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
}

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/v1/products';

  // Signal privado + readonly expuesto = encapsulación
  private readonly _products = signal<Product[]>([]);
  readonly products = this._products.asReadonly();

  async loadProducts(): Promise<void> {
    const products = await firstValueFrom(
      this.http.get<Product[]>(this.apiUrl),
    );
    this._products.set(products);
  }

  async getById(id: string): Promise<Product | undefined> {
    return firstValueFrom(
      this.http.get<Product>(`${this.apiUrl}/${id}`),
    );
  }
}
```

### 7.5 app.config.ts (nuevo bootstrap sin módulos)

```typescript
import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding, withLazyLoadingFeatures } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/animations/async';

import { routes } from './app.routes';
import { authInterceptor, errorInterceptor } from './core/interceptors';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),    // Inputs desde query params/route params
    ),
    provideHttpClient(
      withFetch(),                    // Native fetch
      withInterceptors([authInterceptor, errorInterceptor]),
    ),
    provideAnimationsAsync(),
  ],
};
```

### 7.6 Guard funcional e interceptor funcional

```typescript
// core/guards/auth.guard.ts
import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) return true;

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

// core/interceptors/auth.interceptor.ts
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();

  const cloned = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(cloned);   // Devuelve Observable, aquí sí seguimos con RxJS
};
```

### 7.7 Librerías UI 2026 (elección)

| Librería | Signal-based nativo | Standalone | Cuándo elegirla |
|---|---|---|---|
| **Angular Material** | ✅ (v18+) | ✅ | Design system Google, máxima compatibilidad |
| **PrimeNG** | ✅ (v18+) | ✅ | Componentes empresariales ricos (tablas, grids) |
| **Spartan UI** (shadcn-style) | ✅ | ✅ | Tailwind + copia el código, control total |
| **ng-zorro-antd** | Parcial | ✅ | Ecosistema Ant Design |

```bash
pnpm add @angular/material
# o con Tailwind + Spartan:
pnpm add -D tailwindcss @spartan-ng/cli
```

---

## 8. 🐘 PostgreSQL {#8-postgresql}

### 8.1 Instalación en Linux Mint

```bash
# PostgreSQL 17 (o 18 según disponibilidad en tu momento)
sudo apt install -y postgresql postgresql-contrib postgresql-client
sudo systemctl enable --now postgresql
psql --version

# Acceso inicial (rol postgres = superusuario local peer-auth)
sudo -u postgres psql
```

```sql
-- ══════════ Setup inicial seguro ══════════
CREATE USER ecommerce_admin WITH ENCRYPTED PASSWORD 'Us4-Un4-Contr4señ4-S3gur4!';
CREATE DATABASE ecommerce OWNER ecommerce_admin;

-- Conectarse a la BD creada y habilitar extensiones
\c ecommerce
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";   -- gen_random_uuid() también via pgcrypto
CREATE EXTENSION IF NOT EXISTS "pgcrypto";    -- Encriptación + gen_random_uuid
CREATE EXTENSION IF NOT EXISTS "pg_trgm";     -- Búsqueda fuzzy (LIKE '%term%')
CREATE EXTENSION IF NOT EXISTS "unaccent";    -- Búsqueda sin acentos
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";  -- Análisis de queries lentas

-- Esquema por defecto para la app
CREATE SCHEMA IF NOT EXISTS app AUTHORIZATION ecommerce_admin;

-- Salir
\q
```

### 8.2 Conexión desde la app

```bash
# Cadena de conexión (guárdala en .env, JAMÁS en git)
PGURL="postgresql://ecommerce_admin:password@localhost:5432/ecommerce?schema=app"

# Test rápido desde terminal
psql "$PGURL" -c "SELECT version();"
```

### 8.3 Metacomandos psql esenciales

```bash
psql -U ecommerce_admin -d ecommerce    # Conexión interactiva
```

```
\dt                  -- Listar tablas del esquema actual
\dt app.*            -- Tablas del esquema app
\d+ orders           -- Estructura + índices + stats de la tabla
\x on                -- Salida expandida (vertical) — para registros anchos
\x auto              -- Auto: expandida solo si es necesario (RECOMENDADO en ~/.psqlrc)
\du                  -- Roles y permisos
\dn                  -- Esquemas
\dx                  -- Extensiones instaladas
\df+ app.*           -- Funciones con código fuente
\timing on           -- Mostrar duración de cada query
\pset null ¤         -- Distinguir NULL de string vacío
\ef funcion_nombre   -- Editar función en $EDITOR (¡usa vim/nvim!)
\watch 5             -- Re-ejecutar última query cada 5 seg
\q                   -- Salir

-- Historial y edición
\s                   -- Historial de comandos
\e                   -- Editar la última query en el editor

-- Import/Export
\copy (SELECT * FROM orders WHERE created_at > '2026-01-01')
  TO '/tmp/orders_2026.csv' WITH (FORMAT csv, HEADER true);

\copy orders FROM '/tmp/seed.csv' WITH (FORMAT csv, HEADER true);
```

**`~/.psqlrc` recomendado:**

```sql
\x auto
\pset null '¤'
\timing on
\set QUIET on
\set HISTSIZE 5000
\set HISTFILE ~/.psql_history- :DBNAME
```

### 8.4 Queries de administración y diagnóstico

```sql
-- ══════════ Conexiones activas ══════════
SELECT pid, usename, datname, state,
       now() - query_start AS duracion,
       left(query, 60) AS query
FROM pg_stat_activity
WHERE datname = 'ecommerce' AND state != 'idle'
ORDER BY query_start DESC;

-- Matar una query problemática (¡con cuidado!)
SELECT pg_cancel_backend(12345);   -- Intenta cancelación limpia
SELECT pg_terminate_backend(12345);-- Fuerza desconexión

-- ══════════ Queries más lentas (pg_stat_statements) ══════════
SELECT round(total_exec_time::numeric, 1) AS total_ms,
       calls,
       round(mean_exec_time::numeric, 2) AS promedio_ms,
       left(query, 80) AS query
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;

-- ══════════ Tamaño de tablas e índices ══════════
SELECT relname AS tabla,
       pg_size_pretty(pg_total_relation_size(relid)) AS tam_total,
       pg_size_pretty(pg_relation_size(relid))        AS tam_datos,
       pg_size_pretty(pg_indexes_size(relid))         AS tam_indices
FROM pg_stat_user_tables
ORDER BY pg_total_relation_size(relid) DESC
LIMIT 10;

-- ══════════ Índices nunca usados (candidatos a DROP) ══════════
SELECT schemaname, relname AS tabla, indexrelname AS indice,
       pg_size_pretty(pg_relation_size(indexrelid)) AS tam,
       idx_scan
FROM pg_stat_user_indexes
WHERE idx_scan = 0 AND schemaname = 'app'
ORDER BY pg_relation_size(indexrelid) DESC;

-- ══════════ Bloqueos / deadlocks ══════════
SELECT pid, wait_event_type, wait_event, state, left(query, 60)
FROM pg_stat_activity
WHERE wait_event_type = 'Lock';

-- ══════════ Cache hit ratio (>98% ideal) ══════════
SELECT round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2)
       AS cache_hit_pct
FROM pg_stat_database;
```

### 8.5 Migraciones TypeORM desde el monorepo

```bash
# data-source.ts (separado del AppModule para CLI)
# Generar migración desde diff de entidades
pnpm typeorm migration:generate -d data-source.ts src/migrations/AddOrderStatusIndex

# Aplicar / revertir
pnpm typeorm migration:run -d data-source.ts
pnpm typeorm migration:revert -d data-source.ts

# Ver estado
pnpm typeorm migration:show -d data-source.ts
```

### 8.6 Búsqueda con acentos (patrón es-ES con pg_trgm + unaccent)

```sql
-- Índice para búsqueda fuzzy sin acentos (caso típico hispanohablante)
CREATE INDEX idx_products_name_trgm
ON products
USING gin (unaccent(lower(name)) gin_trgm_ops);

-- Buscar "jamon" encuentra "Jamón Ibérico"
SELECT * FROM products
WHERE unaccent(lower(name)) % 'jamon'
ORDER BY similarity(unaccent(lower(name)), 'jamon') DESC
LIMIT 20;
```

---

## 9. 🔴 Redis {#9-redis}

### 9.1 Instalación y operación

```bash
sudo apt install -y redis-server
sudo systemctl enable --now redis-server

redis-cli ping           # → PONG
redis-cli info memory | grep used_memory_human
redis-cli --stat         # Estadísticas en vivo (1 línea/seg)
redis-cli monitor        # Ver TODOS los comandos en tiempo real (solo debug!)
```

### 9.2 Patrones clave para NestJS

```bash
# ── Cache con TTL ──
redis-cli SET catalog:v1:products '{"json":"..."}' EX 300    # 5 min de TTL
redis-cli GET catalog:v1:products
redis-cli TTL catalog:v1:products                            # Segundos restantes

# ── Contador de rate limiting ──
redis-cli INCR ratelimit:user-123:window
redis-cli EXPIRE ratelimit:user-123:window 60

# ── Pub/Sub (dos terminales para probar) ──
# Terminal 1:  redis-cli SUBSCRIBE order-events
# Terminal 2:  redis-cli PUBLISH order-events '{"orderId":"abc","event":"created"}'

# ── Búsqueda de claves (¡NUNCA KEYS * en producción!) ──
redis-cli --scan --pattern "order:*" --count 1000
redis-cli dbsize
```

### 9.3 Integración con NestJS

```typescript
// infrastructure/cache/redis-cache.service.ts
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisCacheService implements OnModuleDestroy {
  private readonly client = new Redis({
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: 3,
    lazyConnect: false,
  });

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  }

  /** Cache-aside pattern: si no está, ejecuta el loader y cachea */
  async remember<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const fresh = await loader();
    await this.set(key, fresh, ttlSeconds);
    return fresh;
  }

  async invalidatePattern(pattern: string): Promise<void> {
    const stream = this.client.scanStream({ match: pattern, count: 100 });
    for await (const keys of stream) {
      if ((keys as string[]).length) await this.client.del(...(keys as string[]));
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }
}
```

---

## 10. 🐳 Docker + Compose {#10-docker}

### 10.1 Instalación en Linux Mint (repo oficial)

```bash
# Limpiar posibles versiones viejas
sudo apt remove -y docker docker-engine docker.io containerd runc

# Instalar desde repo oficial de Docker
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu noble stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
# Nota: usa "noble" (Ubuntu 24.04) porque Mint 22 deriva de él

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Post-install
sudo usermod -aG docker $USER && newgrp docker
docker run hello-world
docker compose version
```

### 10.2 Dockerfile multi-stage optimizado para NestJS (pnpm)

```dockerfile
# ───────────────────────────────────────────────
# syntax=docker/dockerfile:1.7
# Etapa 1: Dependencias (cacheada por lockfile)
# ───────────────────────────────────────────────
FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /app
COPY pnpm-lock.yaml package.json ./
RUN pnpm install --frozen-lockfile --ignore-scripts

# ───────────────────────────────────────────────
# Etapa 2: Build
# ───────────────────────────────────────────────
FROM node:22-alpine AS builder
RUN corepack enable
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Podas de node_modules para producción
RUN pnpm prune --prod

# ───────────────────────────────────────────────
# Etapa 3: Runner (imagen final mínima, ~150MB)
# ───────────────────────────────────────────────
FROM node:22-alpine AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nestjs

WORKDIR /app
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./

USER nestjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["node", "dist/main.js"]
```

### 10.3 docker-compose.yml para monorepo (con watch para dev)

```yaml
# docker-compose.yml — infraestructura compartida
name: ecommerce

services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: ${DB_USER:-admin}
      POSTGRES_PASSWORD: ${DB_PASSWORD:-secret}
      POSTGRES_DB: ${DB_NAME:-ecommerce}
    ports:
      - "${DB_PORT:-5432}:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./scripts/init-db.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-admin} -d ${DB_NAME:-ecommerce}"]
      interval: 5s
      timeout: 5s
      retries: 10
      start_period: 10s
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 5
    restart: unless-stopped

  # ── Opcional: Admin UIs (solo levantar cuando las necesites) ──
  pgadmin:
    image: dpage/pgadmin4:latest
    profiles: ["tools"]            # Solo arranca con: docker compose --profile tools up
    environment:
      PGADMIN_DEFAULT_EMAIL: dev@local.dev
      PGADMIN_DEFAULT_PASSWORD: admin
    ports:
      - "5050:80"
    depends_on: [postgres]

  redis-insight:
    image: redis/redisinsight:latest
    profiles: ["tools"]
    ports:
      - "5540:5540"
    depends_on: [redis]

volumes:
  pgdata:
  redisdata:
```

```yaml
# docker-compose.dev.yml — API contenerizada con hot reload
# Uso: docker compose -f docker-compose.yml -f docker-compose.dev.yml up api-gateway
services:
  api-gateway:
    build:
      context: .
      dockerfile: apps/api-gateway/Dockerfile.dev
    ports:
      - "3000:3000"
    environment:
      DB_HOST: postgres
      REDIS_HOST: redis
      NODE_ENV: development
    volumes:
      - ./apps:/app/apps           # Código en vivo
      - ./libs:/app/libs
    depends_on:
      postgres:
        condition: service_healthy   # Espera healthcheck, no solo arranque
      redis:
        condition: service_healthy
    develop:
      watch:                         # docker compose watch
        - action: sync
          path: ./apps
          target: /app/apps
        - action: rebuild
          path: ./package.json
```

### 10.4 Comandos Docker 2026

```bash
# ── Ciclo de vida ──
docker compose up -d                          # Levantar en background
docker compose up -d --build                  # Reconstruir imágenes
docker compose up --profile tools -d          # Incluir servicios "tools"
docker compose ps                             # Estado
docker compose stop && docker compose down    # Detener / eliminar
docker compose down -v                        # ⚠️ Elimina VOLÚMENES (borra la BD)

# ── Logs y debugging ──
docker compose logs -f api-gateway            # Follow
docker compose logs --since 10m api-gateway   # Últimos 10 minutos
docker compose exec postgres psql -U admin -d ecommerce   # Shell SQL
docker compose exec api-gateway sh            # Shell del contenedor
docker compose exec redis redis-cli

# ── Limpieza ──
docker system df                              # Cuánto espacio consume Docker
docker system prune -af --volumes             # Limpieza total (cuidado)
docker builder prune -f                       # Cache de builds
docker image prune -a --filter "until=168h"   # Imágenes >7 días

# ── BuildKit / Buildx ──
docker buildx build --load -t myapp:dev .                       # Local
docker buildx build --platform linux/amd64,linux/arm64 \
  -t registry.io/myapp:1.0 --push .                             # Multi-arch

# ── Seguridad ──
docker scout cves myapp:dev                   # Vulnerabilidades de la imagen
docker scout recommendations myapp:dev        # Sugerencias de base image

# ── Monitoreo ──
docker stats                                  # CPU/RAM/Red en vivo
docker stats --no-stream --format \
  "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"

# ── Hot reload en desarrollo (2026) ──
docker compose watch                          # Usa la sección develop.watch
```

---

## 11. 🧰 Nx Monorepo {#11-nx}

### 11.1 Creación del workspace

```bash
pnpm dlx create-nx-workspace@latest spec-it-mono \
  --preset=apps \
  --package-manager=pnpm \
  --nx-cloud=false          # O true para cache remoto (recomendado en equipos)

cd spec-it-mono
```

### 11.2 Generación de apps y libs

```bash
# ── Apps ──
pnpm nx g @nx/nest:app api-gateway --frontendProject=ecommerce-frontend
pnpm nx g @nx/angular:app ecommerce-frontend --style=scss --routing --ssr

# ── Librerías (la clave del monorepo) ──
pnpm nx g @nx/js:lib shared-utils --unitTestRunner=jest
pnpm nx g @nx/js:lib domain-orders --directory=domain            # Dominio puro
pnpm nx g @nx/angular:lib shared-ui --directory=shared           # Componentes UI
pnpm nx g @nx/js:lib order-contracts --directory=contracts \
  --publishable --importPath=@spec-it/order-contracts            # Contratos API compartidos
```

**Estructura resultante:**

```
spec-it-mono/
├── apps/
│   ├── api-gateway/          # NestJS
│   └── ecommerce-frontend/   # Angular
├── libs/
│   ├── domain/orders/        # Entidades de dominio (sin framework)
│   ├── contracts/            # DTOs compartidos FE↔BE (una sola fuente de verdad)
│   └── shared/ui/            # Componentes Angular reutilizables
├── nx.json
└── pnpm-workspace.yaml
```

### 11.3 Comandos Nx esenciales

```bash
# ── Desarrollo ──
pnpm nx serve api-gateway
pnpm nx serve ecommerce-frontend
pnpm nx run-many --target=serve \
  --projects=api-gateway,ecommerce-frontend --parallel

# ── Builds y tests masivos ──
pnpm nx run-many --target=build --all
pnpm nx run-many --target=test --all --parallel=4 --coverage
pnpm nx affected --target=test           # ⭐ Solo lo afectado por tus cambios (vs main)
pnpm nx affected --target=lint
pnpm nx affected:graph                   # Grafo de lo afectado

# ── Análisis ──
pnpm nx graph                            # Visualizar dependencias (abre en navegador)
pnpm nx graph --file=graph.html          # Exportarlo estático
pnpm nx report                           # Qué proyectos existen
pnpm nx reset                            # Limpiar cache local

# ── Migraciones ──
pnpm nx migrate latest                   # Actualizar Nx + paquetes relacionados
pnpm nx migrate --run-migrations         # Ejecutar migraciones automáticas
```

### 11.4 Compartir contratos entre NestJS y Angular (killer feature)

```typescript
// libs/contracts/src/lib/create-order.dto.ts — UNA definición para FE y BE
import { IsArray, IsString, IsInt, Min } from 'class-validator';

export class CreateOrderDto {
  @IsString()
  userId!: string;

  @IsArray()
  items!: OrderItemDto[];
}

export class OrderItemDto {
  @IsString()
  sku!: string;

  @IsInt() @Min(1)
  quantity!: number;
}
```

```typescript
// apps/api-gateway: import desde la lib
import { CreateOrderDto } from '@spec-it/order-contracts';

// apps/ecommerce-frontend: ¡el mismo tipo, cero duplicación!
import type { CreateOrderDto } from '@spec-it/order-contracts';
```

---

## 12. 🌿 Git Avanzado {#12-git}

### 12.1 Configuración base

```bash
git config --global user.name "Tu Nombre"
git config --global user.email "tu@email.com"
git config --global init.defaultBranch main
git config --global pull.rebase true        # Pulls con rebase (historial lineal)
git config --global push.autoSetupRemote true  # push directo de ramas nuevas
git config --global core.editor "code --wait"
git config --global diff.tool delta
git config --global merge.tool delta
git config --global interactive.diffFilter "delta --color-only"
git config --global delta.navigate true
git config --global credential.helper store  # O libsecret en Linux
```

### 12.2 Alias globales (verificación: `git config --global --list`)

```bash
git config --global alias.lg  "log --oneline --graph --decorate --all -20"
git config --global alias.st  "status --short --branch"
git config --global alias.cm  "commit -m"
git config --global alias.cam "commit -a -m"
git config --global alias.amend "commit --amend --no-edit"
git config --global alias.undo "reset --soft HEAD~1"       # Deshacer último commit (mantiene cambios)
git config --global alias.unstage "restore --staged"
git config --global alias.last "log -1 HEAD --stat"
git config --global alias.wip '!git add -A && git commit -m "WIP: checkpoint"'
git config --global alias.contributors "shortlog --summary --numbered"
git config --global alias.alias "config --get-regexp ^alias\\."
```

### 12.3 Comandos de rescate (los que te salvan el día)

```bash
# ── ¿En qué commit rompí esto? ──
git log --oneline -- path/to/file            # Historial de un archivo
git blame -L 10,20 file.ts                    # Quién escribió esas líneas

# ── Recuperar algo "perdido" ──
git reflog                                    # TODOS los movimientos de HEAD
git checkout -b rescue-branch HEAD@{5}        # Volver a un estado previo

# ── Stash avanzado ──
git stash push -m "wip: checkout feature"     # Stash con descripción
git stash list
git stash pop stash@{2}
git stash branch new-branch stash@{0}         # Stash → rama nueva

# ── Buscar en el historial ──
git log -S "deprecatedFunction" --oneline     # Cuándo se añadió/eliminó esta string
git log --grep="JIRA-1234" --oneline          # Commits por mensaje
git log --since="2 weeks ago" --oneline --author="Tu Nombre"

# ── Interactivo (el más poderoso) ──
git rebase -i main                            # Squash/reorder/edit antes del PR
```

### 12.4 Conventional Commits (habilita CHANGELOG automático)

```bash
# Formato: <tipo>[scope opcional]: <descripción>
# feat(auth): add JWT refresh token rotation
# fix(orders): resolve race condition in stock reservation
# refactor(api): replace deprecated .toPromise() with firstValueFrom()
# perf(catalog): memoize product filtering with computed signals
# test(checkout): add e2e tests for payment flow
# docs: document CQRS event flow
# chore(deps): bump @nestjs/core to v11
# BREAKING CHANGE: orders API now requires v2 prefix
```

---

## 13. 🧪 Testing {#13-testing}

### 13.1 Estrategia piramidal

```
        ╱ E2E ╲          Playwright — flujos críticos (5%)
       ╱───────╲
      ╱ Integr. ╲        Testcontainers — repos + DB real (20%)
     ╱───────────╲
    ╱  Unit tests ╲      Jest/Vitest — dominio y handlers (75%)
   ╱───────────────╲
```

### 13.2 Unit tests (Jest) — ver sección 6.6 para ejemplo completo

```bash
pnpm nx test api-gateway                      # Monorepo
pnpm nx test api-gateway --coverage           # Con reporte
pnpm nx test api-gateway -- -t "CreateOrder"  # Filtrar por nombre
pnpm nx test api-gateway -- --watch           # Modo watch
```

### 13.3 Integración con Testcontainers (PostgreSQL real, no mocks)

```typescript
// apps/api-gateway/src/infra/persistence/order.repository.spec.ts
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';

describe('TypeOrmOrderRepository (integración)', () => {
  let container: StartedPostgreSqlContainer;

  beforeAll(async () => {
    // Levanta un PostgreSQL REAL efímero en Docker
    container = await new PostgreSqlContainer('postgres:17-alpine').start();

    const dataSource = new DataSource({
      type: 'postgres',
      url: container.getConnectionUri(),
      entities: [OrderOrmEntity],
      synchronize: true,             // Solo en tests
    });
    await dataSource.initialize();
  }, 60_000);                        // Timeout amplio: pull de imagen + arranque

  afterAll(async () => {
    await container.stop();          // Limpieza total automática
  });

  it('persiste y recupera una orden', async () => {
    const repo = new TypeOrmOrderRepository(dataSource);
    const order = Order.create('user-1', [OrderItem.create('sku-1', 2, 10)]);

    await repo.save(order);
    const found = await repo.findById(order.id);

    expect(found).toBeDefined();
    expect(found!.total).toBe(20);
  });
});
```

```bash
pnpm add -D testcontainers @testcontainers/postgresql
```

### 13.4 E2E con Playwright (frontend + API)

```bash
pnpm dlx playwright install --with-deps   # Navegadores + deps del sistema
```

```typescript
// e2e/checkout.spec.ts
import { test, expect } from '@playwright/test';

test('flujo completo de compra', async ({ page }) => {
  await page.goto('/catalog');

  await page.getByPlaceholder('Buscar productos...').fill('laptop');
  await page.getByRole('button', { name: /añadir al carrito/i }).first().click();

  await page.getByRole('link', { name: /carrito/i }).click();
  await page.getByRole('button', { name: /finalizar compra/i }).click();

  await expect(page.getByText('Pedido confirmado')).toBeVisible({ timeout: 10_000 });
});
```

```bash
pnpm exec playwright test              # Headless
pnpm exec playwright test --ui         # UI interactiva (time travel debugging)
pnpm exec playwright show-report       # Reporte HTML del último run
```

---

## 14. 📊 Observabilidad {#14-observabilidad}

### 14.1 Logging estructurado con Pino (JSON → Loki/Datadog)

```typescript
// main.ts
import { Logger } from 'nestjs-pino';

const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
```

```typescript
// Cualquier servicio — log estructurado con contexto
import { Logger } from 'nestjs-pino';
import { Injectable } from '@nestjs/common';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  async create(cmd: CreateOrderCommand) {
    this.logger.log({ orderId: order.id, userId: cmd.userId }, 'Orden creada');
    this.logger.error({ err, orderId }, 'Fallo al notificar pago');
  }
}
```

### 14.2 OpenTelemetry en NestJS

```typescript
// instrumentation.ts — debe importarse PRIMERO en main.ts
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

export const otelSDK = new NodeSDK({
  traceExporter: new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318/v1/traces',
  }),
  instrumentations: [getNodeAutoInstrumentations()],
});

otelSDK.start();
```

### 14.3 Stack de monitoreo local (Prometheus + Grafana)

```yaml
# docker-compose.observability.yml
services:
  prometheus:
    image: prom/prometheus:latest
    ports: ["9090:9090"]
    volumes:
      - ./observability/prometheus.yml:/etc/prometheus/prometheus.yml:ro

  grafana:
    image: grafana/grafana:latest
    ports: ["3001:3000"]
    environment:
      GF_SECURITY_ADMIN_PASSWORD: admin
    volumes:
      - grafana-data:/var/lib/grafana

  loki:
    image: grafana/loki:latest
    ports: ["3100:3100"]

volumes:
  grafana-data:
```

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d
# Grafana: http://localhost:3001 (admin/admin)
# Prometheus: http://localhost:9090
```

---

## 15. 🔄 CI/CD — GitHub Actions {#15-cicd}

### 15.1 Pipeline completa para monorepo Nx

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true      # Cancela runs obsoletas de la misma PR

jobs:
  lint-test-build:
    runs-on: ubuntu-latest
    timeout-minutes: 20

    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U test"
          --health-interval 5s
          --health-timeout 5s
          --health-retries 10

    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0              # Nx affected necesita historial completo

      - uses: pnpm/action-setup@v4
        with:
          version: 10

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Instalar dependencias
        run: pnpm install --frozen-lockfile

      - name: Lint (solo afectado)
        run: pnpm nx affected --target=lint --base=${{ github.event_name == 'pull_request' && 'origin/main' || 'HEAD~1' }}

      - name: Test (solo afectado)
        run: pnpm nx affected --target=test --parallel=4 --coverage
        env:
          DATABASE_URL: postgres://test:test@localhost:5432/test

      - name: Build (solo afectado)
        run: pnx nx affected --target=build

      - name: Audit de dependencias (sin romper el build)
        run: pnpm audit --audit-level high || true

  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }

      - name: Detectar secrets commiteados
        uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### 15.2 Workflow de deploy (CD)

```yaml
# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    tags: ["v*"]

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4

      - uses: docker/setup-buildx-action@v3

      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - uses: docker/build-push-action@v6
        with:
          context: .
          file: apps/api-gateway/Dockerfile
          push: true
          tags: |
            ghcr.io/${{ github.repository }}/api-gateway:${{ github.ref.name }}
            ghcr.io/${{ github.repository }}/api-gateway:latest
          cache-from: type=gha       # Cache de build en GitHub Actions
          cache-to: type=gha,mode=max
```

---

## 16. 🔐 Seguridad {#16-seguridad}

### 16.1 Checklist de hardening

```bash
# ── Dependencias ──
pnpm audit --audit-level high             # Vulnerabilidades conocidas
pnpm dlx better-npm-audit audit           # Alternativa con mejor output

# ── Secrets en el repo ──
pnpm dlx gitleaks detect --source . --redact

# ── Imágenes Docker ──
docker scout cves api-gateway:latest
docker scout recommendations api-gateway:latest

# ── Pre-commit hooks (husky + lint-staged) ──
pnpm add -D husky lint-staged
pnpm exec husky init
echo "pnpm exec lint-staged" > .husky/pre-commit
```

```jsonc
// package.json
{
  "lint-staged": {
    "*.{ts,html,scss}": ["prettier --write", "eslint --fix"],
    "*.yaml": ["prettier --write"]
  }
}
```

### 16.2 Rate limiting y helmet en NestJS

```typescript
// app.module.ts
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

@Module({
  imports: [
    ThrottlerModule.forRoot([{
      ttl: 60_000,        # 1 minuto
      limit: 100,         # 100 requests/min por IP
    }]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
```

### 16.3 Reglas de .gitignore para este stack

```gitignore
# Node
node_modules/
dist/
coverage/
*.log

# Build artifacts
.nx/
.angular/
.tsbuildinfo

# Ambiente — NUNCA commitear
.env
.env.local
.env.*.local
!.env.example

# IDE (config compartida va en .vscode, esto es personal)
.history/

# OS
.DS_Store
Thumbs.db
```

---

## 17. 📋 Cheat Sheet + Roadmap {#17-cheatsheet}

### 17.1 Comandos de un solo línea (los del día a día)

```bash
# ── Levantar todo el entorno ──
docker compose up -d postgres redis && \
  pnpm nx run-many --target=serve \
  --projects=api-gateway,ecommerce-frontend --parallel

# ── Reset completo de base de datos ──
docker compose down -v && docker compose up -d postgres && \
  sleep 5 && pnpm typeorm migration:run -d data-source.ts

# ── Buscar TODOs en todo el monorepo ──
rg "TODO|FIXME|HACK" --type ts --glob '!**/node_modules/**' --glob '!**/dist/**'

# ── Eliminar todos los node_modules del monorepo (recuperar GBs) ──
fd -t d node_modules -X rm -rf

# ── Ver qué ocupa los puertos de desarrollo ──
ss -tlnp | grep -E '3000|4200|5432|6379'

# ── Analizar bundle del frontend ──
pnpm nx build ecommerce-frontend --stats-json && \
  npx webpack-bundle-analyzer dist/apps/ecommerce-frontend/stats.json

# ── Qué ha cambiado desde main (rama actual) ──
git diff main...HEAD --stat

# ── Top 10 procesos por RAM ──
ps aux --sort=-%mem | head -11

# ── Espacio libre y tamaño de Docker ──
df -h / && docker system df
```

### 17.2 Hoja de ruta de aprendizaje (8 semanas)

| Semana | Tecnología | Objetivos concretos | Verificación |
|---|---|---|---|
| **1** | Linux Mint + Terminal | Instalar zsh, p10k, tmux, CLI tools Rust; crear alias personalizados | Navega solo con `z`, `rg`, `fd` sin tocar el mouse |
| **2** | Node + pnpm + Git | nvm, corepack, conventional commits, rebase interactivo, reflog | Recupera un commit "perdido" con `git reflog` |
| **3** | PostgreSQL | psql metacomandos, extensiones, EXPLAIN ANALYZE, migraciones | Encuentra y optimizas una query lenta |
| **4** | Docker + Compose | Multi-stage, healthchecks, `depends_on` con condiciones, compose watch | Tu app arranca con `docker compose up` de cero |
| **5** | NestJS + CQRS | Commands/queries handlers, eventos, guards, interceptors, Swagger | Un endpoint CRUD completo con tests unitarios |
| **6** | Angular Signals | `signal/computed/effect`, control flow `@for/@if`, guards funcionales | Un feature completo sin un solo `subscribe()` |
| **7** | Nx + Testing | Workspace, `affected`, libs compartidas, Testcontainers, Playwright | `nx affected` pasa en <2 min; 1 E2E verde |
| **8** | CI/CD + Observabilidad | GitHub Actions completa, OTEL traces, logs Pino→Grafana | PR verde desde commit hasta imagen en registry |

### 17.3 Principios transversales (lo que separa a un senior)

1. **Determinismo:** el mismo comando debe producir el mismo resultado en tu máquina, la de tu colega y en CI. Eso es `--frozen-lockfile`, `--frozen-lockfile` en Docker, y lockfiles commiteados.
2. **Todo como código:** extensiones de VS Code (`extensions.json`), settings, dotfiles, compose files — versionados y reproducibles.
3. **Fallos ruidosos:** healthchecks en cada servicio, `enableShutdownHooks`, logs estructurados con contexto (orderId, userId), errores de dominio tipados.
4. **Blast radius mínimo:** imágenes Docker con usuario no-root, `nx affected` para no testear lo que no cambió, rate limiting por defecto, `.env` jamás en git.
5. **Una fuente de verdad:** los contratos API viven en `libs/contracts` y los consumen Angular y NestJS — cero duplicación de tipos.

---

## 📌 Cierre

Este stack (NestJS + Angular + PostgreSQL + Redis + Docker + Nx, todo sobre Linux Mint con una terminal moderna) es **coherente por diseño**: TypeScript de punta a punta, signals y CQRS como patrón mental compartido de reactividad, y Nx unificando el ciclo de vida. Domina las piezas en el orden del roadmap, pero vuelve siempre a los principios transversales — ahí está la diferencia entre operar herramientas y diseñar sistemas.

¿Quieres que profundice en alguna sección específica (por ejemplo, event sourcing completo con NestJS, la configuración de Grafana dashboards, o un Dev Container para el monorepo)?