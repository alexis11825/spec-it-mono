Write-Host "Iniciando servidor Chrome DevTools MCP..." -ForegroundColor Green
Write-Host ""
Write-Host "Asegurate de que Chrome este abierto con la depuracion remota habilitada" -ForegroundColor Yellow
Write-Host "Visita chrome://inspect/#remote-debugging en Chrome antes de continuar" -ForegroundColor Yellow
Write-Host ""
Read-Host -Prompt "Presiona ENTER para continuar despues de verificar Chrome"

Write-Host ""
Write-Host "Iniciando chrome-devtools-mcp..." -ForegroundColor Cyan
npx chrome-devtools-mcp