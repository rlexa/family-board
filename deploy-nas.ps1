# Full deploy to the NAS over SSH: build the image + tar locally, ship it,
# import it on the NAS, and recreate the compose stack there. No GUI steps.
#
# Usage:  .\deploy-nas.ps1                      # defaults: admin@192.168.1.144:22
#         .\deploy-nas.ps1 -NasHost 10.0.0.5 -NasPort 2222
#
# Authentication: the script asks for the NAS password ONCE at the start and
# holds it in memory, reusing it for the scp upload, the ssh session, and the
# remote sudo - no further prompts, and nothing is written to disk or to the
# NAS. Windows OpenSSH cannot read a password from stdin, so SSH_ASKPASS
# (forced via SSH_ASKPASS_REQUIRE=force) feeds ssh/scp from a helper program,
# and the remote sudo reads the password from stdin via `sudo -S`. The helper
# file contains no secret (it echoes an environment variable). Requires:
# Docker locally, OpenSSH client >= 8.4 (built into Windows 10+), Container
# Manager installed on the NAS (docker CLI at /usr/local/bin/docker), and SSH
# enabled in DSM.

param(
  # NAS connection details.
  [string]$NasHost = '192.168.1.144',
  [int]$NasPort = 22,
  [string]$NasUser = 'admin',
  # Where the stack lives on the NAS (Container Manager convention).
  [string]$RemoteDir = '/volume1/docker/family-board',
  # Host folder mounted read-only at /photos inside the app container.
  [string]$PhotoDir = '/volume1/photos/carousel'
)

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$deployDir = Join-Path $root 'deploy'
$tarPath = Join-Path $deployDir 'family-board.tar'
$composeFile = Join-Path $root 'docker-compose.nas.yml'
$certsDir = Join-Path $root 'deploy' | Join-Path -ChildPath 'certs'
$caddyfile = Join-Path $deployDir 'Caddyfile'
$image = 'family-board:latest'
$caddyImage = 'caddy:2-alpine'

# ---------------------------------------------------------------------------
# 0. Preconditions
# ---------------------------------------------------------------------------

foreach ($tool in 'docker', 'scp', 'ssh', 'tar') {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "$tool not found on this machine - install Docker and the OpenSSH client."
  }
}

# ---------------------------------------------------------------------------
# 0b. Ask for the NAS password once and hold it in memory. SSH_ASKPASS lets
#     ssh/scp fetch it from a helper program on demand (no prompt), and the
#     remote sudo reads it from stdin. Wiped in the finally block below.
# ---------------------------------------------------------------------------

$secure = Read-Host "NAS password for $NasUser@$NasHost" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$nasPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

# Helper ssh/scp invoke to obtain the password. Delayed expansion (!VAR) emits
# the value verbatim even when it contains & ^ % ! or quotes (verified).
$askpassPath = Join-Path $env:TEMP 'family-board-askpass.cmd'
Set-Content -Path $askpassPath -Encoding ascii -Value @(
  '@echo off'
  'setlocal enabledelayedexpansion'
  'echo !NAS_PW!'
)
$env:SSH_ASKPASS = $askpassPath
$env:SSH_ASKPASS_REQUIRE = 'force'
$env:NAS_PW = $nasPassword

# accept-new auto-adds the host key (no interactive yes/no).
$sshOpts = @('-o', 'StrictHostKeyChecking=accept-new')

try {
  # ---------------------------------------------------------------------------
  # 1. Build the image and write the deployment tar (same steps as deploy.ps1).
  # ---------------------------------------------------------------------------

  Write-Host '==> Building image and deployment tar...'
  New-Item -ItemType Directory -Path $deployDir -Force | Out-Null

  docker build -t $image -f (Join-Path $root 'backend/Dockerfile') $root
  if ($LASTEXITCODE -ne 0) { throw "docker build failed (exit $LASTEXITCODE)" }

  docker pull $caddyImage
  if ($LASTEXITCODE -ne 0) { throw "docker pull $caddyImage failed (exit $LASTEXITCODE)" }

  docker save -o $tarPath $image $caddyImage
  if ($LASTEXITCODE -ne 0) { throw 'docker save failed' }

  $sizeMb = [math]::Round((Get-Item $tarPath).Length / 1MB, 1)
  Write-Host "    $tarPath ($sizeMb MB)"

  # ---------------------------------------------------------------------------
  # 2. The remote deploy script. It runs as root on the NAS (sudo -S reads the
  #    password from stdin), moves the uploaded files out of /tmp into the
  #    project dir, imports the tar, removes any legacy Container Manager
  #    containers, and recreates the compose stack. Shipped as a file (not
  #    piped over stdin) so sudo's stdin and the script never share a stream.
  # ---------------------------------------------------------------------------

  $remoteScript = @'
set -euo pipefail

DOCKER=/usr/local/bin/docker
[ -x "$DOCKER" ] || { echo "ERROR: $DOCKER not found - is Container Manager installed?" >&2; exit 1; }

# Compose: v2 plugin ("docker compose") or v1 binary ("docker-compose").
if $DOCKER compose version >/dev/null 2>&1; then
  COMPOSE="$DOCKER compose"
elif [ -x /usr/local/bin/docker-compose ]; then
  COMPOSE=/usr/local/bin/docker-compose
else
  echo "ERROR: no docker compose found" >&2; exit 1
fi

REMOTE="__REMOTEDIR__"
PHOTODIR="__PHOTODIR__"
PREFIX="__PREFIX__"

mkdir -p "$REMOTE" "$REMOTE/certs"
# The photo folder is a bind-mount source; docker requires it to exist on the
# host before the container starts (otherwise "Bind mount failed").
mkdir -p "$PHOTODIR"

# Move the uploaded files out of /tmp into the project dir (overwrite = update).
mv -f /tmp/family-board.tar "$REMOTE/family-board.tar"
mv -f /tmp/docker-compose.nas.yml "$REMOTE/docker-compose.nas.yml"

# Certs + Caddyfile arrive as one tarball; extract into the project dir.
if [ -f "/tmp/$PREFIX.certs.tar" ]; then
  tar -xf "/tmp/$PREFIX.certs.tar" -C "$REMOTE"
  rm -f "/tmp/$PREFIX.certs.tar"
fi
rm -f /tmp/family-board.tar /tmp/docker-compose.nas.yml

# Import the tar - replaces the family-board:latest and caddy:2-alpine tags.
$DOCKER load -i "$REMOTE/family-board.tar"

# Takeover: remove legacy Container Manager containers (the names used by the
# GUI project in docs/DEPLOY.md) so the CLI compose stack owns ports 8080/8443.
for name in family-board family-board-caddy; do
  if $DOCKER ps -a --format '{{.Names}}' | grep -qx "$name"; then
    echo "Removing legacy Container Manager container: $name"
    $DOCKER rm -f "$name"
  fi
done

cd "$REMOTE"
PHOTO_DIR="$PHOTODIR" $COMPOSE -f docker-compose.nas.yml up -d --remove-orphans

# Status display - best effort only. The NAS compose plugin may reject `ps`
# (it prints a usage banner instead), so fall back to plain docker ps. The
# deploy must never fail over the status display.
$COMPOSE -f docker-compose.nas.yml ps 2>/dev/null \
  || $DOCKER ps --filter 'name=family-board' --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
'@

  # Unique per-run prefix so the uploaded names can't collide in /tmp.
  $prefix = "family-board-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
  $remoteScript = $remoteScript.Replace('__REMOTEDIR__', $RemoteDir).
    Replace('__PHOTODIR__', $PhotoDir).
    Replace('__PREFIX__', $prefix)

  # ---------------------------------------------------------------------------
  # 3. Upload everything with one scp (password comes from SSH_ASKPASS - no
  #    prompt). scp flattens the files into /tmp; the remote script moves them
  #    into the project dir. (sftp -b forces BatchMode=yes and cannot prompt,
  #    so scp. -O forces the legacy SCP protocol: OpenSSH 9+ scp defaults to
  #    SFTP, but Synology DSM ships SFTP as a separate off-by-default service,
  #    so the server refuses the sftp subsystem ("subsystem request failed on
  #    channel 0"). The legacy protocol runs scp over the remote shell instead
  #    - no SFTP needed.)
  # ---------------------------------------------------------------------------

  $scriptFile = Join-Path $env:TEMP "$prefix.sh"
  Set-Content -Path $scriptFile -Value $remoteScript -Encoding ascii

  $shipCerts = (Test-Path $certsDir) -and (Test-Path $caddyfile)
  $certsTar = $null
  if ($shipCerts) {
    # Bundle certs/ + Caddyfile into one tarball (small) so the remote side can
    # extract them into the project dir with the right structure.
    $bundleDir = Join-Path $env:TEMP "$prefix.bundle"
    New-Item -ItemType Directory -Path (Join-Path $bundleDir 'certs') -Force | Out-Null
    Get-ChildItem $certsDir -File | ForEach-Object {
      Copy-Item $_.FullName (Join-Path $bundleDir "certs\$($_.Name)") -Force
    }
    Copy-Item $caddyfile (Join-Path $bundleDir 'Caddyfile') -Force
    $certsTar = Join-Path $env:TEMP "$prefix.certs.tar"
    tar -cf $certsTar -C $bundleDir certs Caddyfile
    if ($LASTEXITCODE -ne 0) { throw 'certs tar failed' }
    Remove-Item $bundleDir -Recurse -Force
  }

  $uploads = @($tarPath, $composeFile, $scriptFile)
  if ($certsTar) { $uploads += $certsTar }

  Write-Host "==> Uploading to $NasUser@$NasHost ..."
  & scp -O @sshOpts -P $NasPort -- $uploads "${NasUser}@${NasHost}:/tmp/"
  if ($LASTEXITCODE -ne 0) { throw 'upload failed' }
  Remove-Item $scriptFile -ErrorAction SilentlyContinue
  if ($certsTar) { Remove-Item $certsTar -ErrorAction SilentlyContinue }

  # ---------------------------------------------------------------------------
  # 4. Deploy on the NAS. The password is piped into ssh's stdin and the remote
  #    `sudo -S -p ''` reads it from stdin (no interactive prompt). The script
  #    runs from the uploaded file, so the two never share a stdin stream.
  # ---------------------------------------------------------------------------

  Write-Host '==> Deploying on the NAS...'
  # Keep the deploy script's exit code (the trailing rm must not mask it).
  $remoteCmd = "sudo -S -p '' bash /tmp/$prefix.sh; rc=`$?; rm -f /tmp/$prefix.sh; exit `$rc"
  "$nasPassword`n" | & ssh @sshOpts -p $NasPort "$NasUser@$NasHost" $remoteCmd
  if ($LASTEXITCODE -ne 0) { throw 'remote deploy failed' }

  Write-Host ''
  Write-Host "Deployed. App: http://${NasHost}:8080  PWA: https://${NasHost}:8443"
}
finally {
  # Wipe everything: helper file, env vars, in-memory password.
  Remove-Item $askpassPath -Force -ErrorAction SilentlyContinue
  Remove-Item Env:\SSH_ASKPASS, Env:\SSH_ASKPASS_REQUIRE, Env:\NAS_PW -ErrorAction SilentlyContinue
  $nasPassword = $null
}