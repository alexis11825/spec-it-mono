# Resumen de cobertura por proyecto a partir de los informes HTML de Jest
# (el preset de Nx usa coverageReporters: ['html'], así que no hay tabla en consola).
# Uso: powershell -ExecutionPolicy Bypass -File scripts/coverage-summary.ps1
$files = @(
  @{ Name='ecommerce-backend';    Path='coverage\apps\ecommerce-enterprise\backend\index.html' },
  @{ Name='inventory-service';    Path='coverage\apps\ecommerce-enterprise\backend\services\inventory-service\index.html' },
  @{ Name='notification-service'; Path='coverage\apps\ecommerce-enterprise\backend\services\notification-service\index.html' },
  @{ Name='order-service';        Path='coverage\apps\ecommerce-enterprise\backend\services\order-service\index.html' },
  @{ Name='payment-service';      Path='coverage\apps\ecommerce-enterprise\backend\services\payment-service\index.html' },
  @{ Name='product-service';      Path='coverage\apps\ecommerce-enterprise\backend\services\product-service\index.html' },
  @{ Name='ecommerce-frontend';   Path='coverage\apps\ecommerce-enterprise\frontend\index.html' },
  @{ Name='env-validator';        Path='coverage\libs\env-validator\index.html' },
  @{ Name='observability';        Path='coverage\libs\observability\index.html' },
  @{ Name='service-auth';         Path='coverage\libs\service-auth\index.html' },
  @{ Name='shared-models';        Path='coverage\shared\index.html' }
)

foreach ($entry in $files) {
  $f = $entry.Path
  if (-not (Test-Path $f)) {
    Write-Output "$($entry.Name) | FILE NOT FOUND"
    continue
  }
  $h = Get-Content $f -Raw
  $i = $h.IndexOf('<h1>All files</h1>')
  if ($i -lt 0) {
    Write-Output "$($entry.Name) | NO SUMMARY"
    continue
  }
  $sub = $h.Substring($i, 3000)
  $re = [regex]'<span class="strong">([\d.]+)%\s*</span>\s*<span class="quiet">(\w+)</span>'
  $matches = $re.Matches($sub)
  $v = @{}
  foreach ($m in $matches) {
    $v[$m.Groups[2].Value] = $m.Groups[1].Value
  }
  $s = if ($v.ContainsKey('Statements')) { $v['Statements'] } else { '?' }
  $b = if ($v.ContainsKey('Branches')) { $v['Branches'] } else { '?' }
  $fn = if ($v.ContainsKey('Functions')) { $v['Functions'] } else { '?' }
  $l = if ($v.ContainsKey('Lines')) { $v['Lines'] } else { '?' }
  Write-Output "$($entry.Name) | Stmts=$s% Branch=$b% Funcs=$fn% Lines=$l%"
}
