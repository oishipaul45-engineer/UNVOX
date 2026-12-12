$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$index = Join-Path $root 'frontend\index.html'
$src = Join-Path $PSScriptRoot 'sense-companion.js'
$dest = Join-Path $root 'frontend\public\unvox-live\sense-companion.js'
if (-not (Test-Path $index)) { throw 'Run installer from the SENTRA project root.' }
if (-not (Test-Path $src)) { throw 'Missing sense-companion.js. Extract the whole ZIP.' }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if (Test-Path $dest) { Copy-Item $dest "$dest.backup-$stamp" }
Copy-Item $src $dest -Force
Copy-Item $index "$index.backup-sense-$stamp"
$html = [System.IO.File]::ReadAllText($index, [System.Text.Encoding]::UTF8)
$tag = '<script src="/unvox-live/sense-companion.js" defer></script>'
if (-not $html.Contains($tag)) {
  if (-not $html.Contains('</body>')) { throw 'index.html missing </body>. Backup created; installation stopped.' }
  $html = $html.Replace('</body>', "$tag`n</body>")
  [System.IO.File]::WriteAllText($index, $html, (New-Object System.Text.UTF8Encoding($false)))
}
node --check $dest
if ($LASTEXITCODE -ne 0) { throw 'JavaScript validation failed.' }
Write-Host 'PASS: Voice companion installed and JavaScript syntax checked.' -ForegroundColor Green
Write-Host 'Preference is saved locally on this device in this prototype, not yet Geniffy.'
Write-Host 'No backend or model changes were made.'
