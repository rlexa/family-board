# Build the production image and write the deployment tar into deploy/ (gitignored).
# Then upload deploy/family-board.tar via File Station and import it in Container
# Manager - see docs/DEPLOY.md.

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$deployDir = Join-Path $root 'deploy'
$tarPath = Join-Path $deployDir 'family-board.tar'
$image = 'family-calendar-family-board:latest'

New-Item -ItemType Directory -Path $deployDir -Force | Out-Null

docker build -t $image -f (Join-Path $root 'backend/Dockerfile') $root
if ($LASTEXITCODE -ne 0) { throw "docker build failed (exit $LASTEXITCODE)" }

docker save -o $tarPath $image
if ($LASTEXITCODE -ne 0) { throw "docker save failed (exit $LASTEXITCODE)" }

$sizeMb = [math]::Round((Get-Item $tarPath).Length / 1MB, 1)
Write-Host ''
Write-Host "Wrote $tarPath ($sizeMb MB)."
Write-Host 'Next: upload it via File Station, then Container Manager -> Image -> Action -> Import.'