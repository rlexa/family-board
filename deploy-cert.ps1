# Regenerate the HTTPS cert for the NAS (so phones can install the app as a
# PWA) and the Caddyfile - all into deploy/ (gitignored), same place as the
# tar. Then upload deploy/certs/ + deploy/Caddyfile via File Station and
# install deploy/rootCA.pem on each phone - see docs/DEPLOY.md.

param(
  # NAS address the cert must cover (LAN IP or hostname).
  [string]$NasHost = '192.168.1.144'
)

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$deployDir = Join-Path $root 'deploy'
$certsDir = Join-Path $deployDir 'certs'

New-Item -ItemType Directory -Path $certsDir -Force | Out-Null

# Locate mkcert; download the release binary into deploy/tools if missing.
$mkcert = Get-Command mkcert -ErrorAction SilentlyContinue
if (-not $mkcert) {
  $toolsDir = Join-Path $deployDir 'tools'
  New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null
  $exe = Join-Path $toolsDir 'mkcert.exe'
  if (-not (Test-Path $exe)) {
    Write-Host 'mkcert not found - downloading release binary...'
    Invoke-WebRequest -Uri 'https://dl.filippo.io/mkcert/latest?for=windows/amd64' -OutFile $exe -UseBasicParsing
  }
  $mkcert = $exe
}

# Create (or reuse) the local CA and trust it on this machine.
& $mkcert -install
if ($LASTEXITCODE -ne 0) { throw "mkcert -install failed (exit $LASTEXITCODE)" }

# Hand the CA cert to the phones (Settings > Security > install CA certificate).
$caroot = & $mkcert -CAROOT
Copy-Item (Join-Path $caroot 'rootCA.pem') (Join-Path $deployDir 'rootCA.pem') -Force

# Leaf cert for the NAS (+ localhost so the dev machine can test it too).
# mkcert issues it valid for ~2 years 3 months (825 days) - mkcert has no
# expiry flag. Re-run this script when it lapses; the CA (10 years) stays.
$certPem = Join-Path $certsDir 'nas.pem'
$keyPem = Join-Path $certsDir 'nas-key.pem'
& $mkcert -cert-file $certPem -key-file $keyPem $NasHost localhost 127.0.0.1
if ($LASTEXITCODE -ne 0) { throw "mkcert failed (exit $LASTEXITCODE)" }

# Caddy front: TLS on 8443, proxy to the app container. The listener is
# ":8443" - inside the container the NAS IP doesn't exist, so Caddy must bind
# all interfaces (Docker maps the published port); the tls directive picks
# the cert explicitly since there's no hostname to auto-match.
$tab = "`t"
$caddyfile = ":8443 {`n$($tab)tls /certs/nas.pem /certs/nas-key.pem`n$($tab)reverse_proxy family-board:8080`n}"
Set-Content -Path (Join-Path $deployDir 'Caddyfile') -Value $caddyfile -Encoding ascii

Write-Host ''
Write-Host "Wrote $certPem, $keyPem, Caddyfile and rootCA.pem into deploy/."
Write-Host 'Next: upload deploy/certs/ + deploy/Caddyfile via File Station,'
Write-Host 'add the caddy service to the project (docs/DEPLOY.md), and install'
Write-Host 'deploy/rootCA.pem on each phone.'