# Requiere PowerShell como administrador.
# Actualiza WSL (necesario para Docker Desktop en este equipo).

Write-Output "== Actualizando WSL =="
wsl --update
Write-Output "exit=$LASTEXITCODE"

Write-Output "== Fijando version 2 =="
wsl --set-default-version 2

Write-Output "== Estado =="
wsl --status
wsl --version

Write-Output "== Listo. Cierra y abre Docker Desktop =="
