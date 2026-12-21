# PowerShell script para generar y acumular resúmenes del proyecto
# 
# Uso:
# .\generate-project-summary.ps1 "tu resumen aquí"

param(
    [Parameter(Mandatory=$true)]
    [string]$SummaryContent
)

$SummaryFilePath = Join-Path $PSScriptRoot "PROJECT_SUMMARY.md"
$Timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ss.fffZ"

$FormattedSummary = @"
---
Fecha: $Timestamp
---

$SummaryContent

---

"@

# Leer contenido existente o crear vacío si no existe
$ExistingContent = ""
if (Test-Path $SummaryFilePath) {
    $ExistingContent = Get-Content $SummaryFilePath -Raw
}

# Escribir nuevo contenido (nuevo resumen + contenido existente)
$NewContent = $FormattedSummary + $ExistingContent
Set-Content -Path $SummaryFilePath -Value $NewContent -Encoding UTF8

Write-Host "Resumen agregado exitosamente a $SummaryFilePath"