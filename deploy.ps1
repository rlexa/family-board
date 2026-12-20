# Build the production image and write the deployment tar into deploy/ (gitignored).
# The tar carries both images (app + caddy TLS front) so the NAS needs no
# internet. This is build-only; .\deploy-nas.ps1 runs these same steps and then
# ships + imports the tar over SSH (see docs/DEPLOY.md).

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$deployDir = Join-Path $root 'deploy'
$tarPath = Join-Path $deployDir 'family-board.tar'
$image = 'family-board:latest'
$caddyImage = 'caddy:2-alpine'

New-Item -ItemType Directory -Path $deployDir -Force | Out-Null

docker build -t $image -f (Join-Path $root 'backend/Dockerfile') $root
if ($LASTEXITCODE -ne 0) { throw "docker build failed (exit $LASTEXITCODE)" }

docker pull $caddyImage
if ($LASTEXITCODE -ne 0) { throw "docker pull $caddyImage failed (exit $LASTEXITCODE)" }

docker save -o $tarPath $image $caddyImage
if ($LASTEXITCODE -ne 0) { throw "docker save failed (exit $LASTEXITCODE)" }

$sizeMb = [math]::Round((Get-Item $tarPath).Length / 1MB, 1)
Write-Host ''
Write-Host "Wrote $tarPath ($sizeMb MB)."
Write-Host 'Next: run .\deploy-nas.ps1 to ship and deploy it over SSH (see docs/DEPLOY.md).'