$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$index = Join-Path $root 'frontend\index.html'
$destination = Join-Path $root 'frontend\public\unvox-live'
if (!(Test-Path $index)) { throw 'Run from the SENTRA project root.' }
$sourceJs = Join-Path $PSScriptRoot 'sense-companion-v2.js'
$sourceCss = Join-Path $PSScriptRoot 'sense-companion-v2.css'
if (!(Test-Path $sourceJs) -or !(Test-Path $sourceCss)) { throw 'Extract the complete package before installation.' }
node --check $sourceJs
if ($LASTEXITCODE -ne 0) { throw 'JavaScript syntax validation failed. Nothing was installed.' }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
New-Item -ItemType Directory -Force -Path $destination | Out-Null
Copy-Item $index "$index.backup-sense-v2-$stamp"
foreach ($name in @('sense-companion-v2.js','sense-companion-v2.css')) {
  $dest = Join-Path $destination $name
  if (Test-Path $dest) { Copy-Item $dest "$dest.backup-$stamp" }
  Copy-Item (Join-Path $PSScriptRoot $name) $dest -Force
}
$html = [System.IO.File]::ReadAllText($index)
# Replace the old voice companion, so it doesn't create a second full-width strip.
$html = $html.Replace('<script src="/unvox-live/sense-companion.js" defer></script>', '')
$html = $html.Replace('<script src="/unvox-live/sense-companion-v2.js" defer></script>', '')
$html = $html.Replace('<link rel="stylesheet" href="/unvox-live/sense-companion-v2.css">', '')
if (!$html.Contains('</head>') -or !$html.Contains('</body>')) { throw 'Unexpected index.html structure; restore from backup.' }
$html = $html.Replace('</head>', '<link rel="stylesheet" href="/unvox-live/sense-companion-v2.css">' + "`n</head>")
$html = $html.Replace('</body>', '<script src="/unvox-live/sense-companion-v2.js" defer></script>' + "`n</body>")
[System.IO.File]::WriteAllText($index,$html,(New-Object System.Text.UTF8Encoding($false)))
Write-Host 'PASS: SENSE upgraded to an expandable navigation box.' -ForegroundColor Green
Write-Host 'PASS: Existing SOS, Geniffy backend and trained gesture model unchanged.' -ForegroundColor Green
Write-Host 'NOTE: Voice recognition still needs browser permission. Export requires explicit confirmation.'
