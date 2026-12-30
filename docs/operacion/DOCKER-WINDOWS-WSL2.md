# Docker en Windows 10 (Docker Desktop + WSL2) — instalación y uso del stack

Runbook del host de desarrollo Windows 10 22H2 (build 19045) con Docker Desktop y backend WSL2.

## Requisitos comprobados en esta máquina

| Condición | Estado |
|---|---|
| Windows 10 22H2 (19045) | OK (mínimo de WSL2: 19041) |
| CPU con VT-x + SLAT en BIOS | OK (i7-6600U, `HypervisorPresent=False`) |
| RAM 32 GB | OK |
| Disco C: ~25 GB libres | Suficiente para el stack; vigilar espacio y limpiar con `docker system prune` |
| Características WSL / VirtualMachinePlatform / HypervisorPlatform | Habilitadas con DISM elevado + reinicio |
| Puertos 5432 / 6379 / 8069 | Ocupados por PostgreSQL 15, Redis y Odoo locales: detenerlos antes de `docker compose up` |
| Puertos 3000–3005 y 4200 | Libres |

## Instalación (una sola vez)

1. PowerShell **como administrador**:

   ```bat
   dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
   dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
   dism.exe /online /enable-feature /featurename:HypervisorPlatform /all /norestart
   ```

   `HypervisorPlatform` permite que VMware Workstation 16.1.2 siga arrancando VMs en modo ULM junto a Hyper-V.

2. Reiniciar Windows.

3. Actualizar WSL y fijar versión 2:

   ```powershell
   wsl --update
   wsl --set-default-version 2
   wsl --status
   ```

4. Instalar Docker Desktop (winget):

   ```powershell
   winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements
   ```

   Alternativa manual: descargar `Docker Desktop Installer.exe` y ejecutar
   `Docker Desktop Installer.exe install --backend=wsl-2 --accept-license`.

5. Abrir Docker Desktop: backend **WSL 2**, disco de datos en **C:** (valor por defecto), sin login obligatorio.
   Si la descarga de imágenes falla por la red/VPN, configurar proxy en
   *Settings → Resources → Proxies*.

6. Verificar:

   ```powershell
   docker version
   docker compose version
   docker run --rm hello-world
   ```

## Alternar servicios locales y contenedores (mismos puertos)

El `docker-compose.yml` publica 5432, 6379 y 8069, igual que los servicios locales:

```powershell
# Detener PostgreSQL local (requiere elevación)
Stop-Service postgresql-x64-15
# Detener Redis local (proceso redis-server de C:\Redis) y Odoo local (python en 8069)
Stop-Process -Name redis-server
```

Con el stack Docker arriba, los servicios locales no pueden arrancarse hasta `docker compose down`.

## Ajustes aplicados al repo para Docker

- `.dockerignore` en la raíz del monorepo (el build context es `.`): evita `node_modules`, `dist`, `.git` y `.env` en el contexto.
- `apps/ecommerce-enterprise/frontend/nginx.conf`: HTTP en **8080** (el contenedor corre como `appuser` non-root, no puede bindear < 1024), sin redirección TLS (la termina el Ingress/proxy), y `proxy_pass http://gateway:3000` conservando `/api/v1/...`.
- `apps/ecommerce-enterprise/frontend/Dockerfile`: `EXPOSE 8080`.
- `docker-compose.yml`: `frontend` publica `4200:8080` y ya no fuerza `user: "1000:1000"` (usa el `USER appuser` del Dockerfile para poder escribir caché/log/pid de nginx).
- `docker-compose*.yml`: eliminada la clave obsoleta `version: '3.8'`.
- `k8s/frontend-deployment.yaml`: puerto de contenedor/probes/targetPort a 8080 (el Service sigue en 80).
- `odoo/custom-addons/.gitkeep` para el bind mount de addons de Odoo.

## Comandos del stack

```powershell
docker compose config -q          # valida compose + .env
docker compose build              # 7 imágenes: gateway, 5 servicios, frontend
docker compose up -d
docker compose ps
docker compose logs -f gateway payment-service
docker compose down
```

## Verificación rápida

```powershell
curl.exe http://localhost:3000/health
foreach ($p in 3001..3005) { curl.exe "http://localhost:$p/health" }
curl.exe -I http://localhost:4200/
```

Nota: el servicio `odoo` del compose arranca con base nueva (no se migran los datos locales); crear la BD `odoo` en http://localhost:8069 si se quiere integrar catálogo/stock.
