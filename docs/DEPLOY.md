# Deploying to the NAS

The image is built on the dev machine and shipped to the NAS over SSH as a tar,
imported, and run as a Docker Compose stack — no File Station, no Container
Manager GUI. One script does the whole flow:

```powershell
.\deploy-nas.ps1
```

(Container Manager has no Dockerfile build feature, and the frontend build stage
would spike past 1 GB of RAM anyway, so the build stays on the dev machine.)

## Prerequisites

- **SSH enabled in DSM**: Control Panel → Terminal → enable the SSH service.
  Only local-admin accounts may SSH.
- **Container Manager installed** on the NAS — it provides the docker CLI at
  `/usr/local/bin/docker`. That path is not on the non-interactive SSH `PATH`,
  so the deploy script calls it by full path under `sudo`.
- On the dev machine: Docker and the Windows OpenSSH client (`scp`, `ssh`,
  `tar` — built into Windows 10+).

## HTTPS cert (one-time, needed for PWA install)

Android Chrome only offers "Install app" over HTTPS, so the NAS front-doors the
app with Caddy and a locally trusted certificate. Generate it on the dev
machine:

```powershell
.\deploy-cert.ps1          # defaults to the NAS at 192.168.1.144; pass -NasHost to override
```

The script downloads `mkcert` into `deploy/tools/` if it isn't installed, then
writes into `deploy/` (gitignored, same folder as the tar):

- `certs/nas.pem` + `certs/nas-key.pem` — leaf cert for the NAS (valid ~2 years)
- `Caddyfile` — TLS on 8443, reverse proxy to `family-board:8080`
- `rootCA.pem` — the local CA; **install this on every phone** (leaf renewal
  doesn't require touching the phones — the CA lives 10 years)

`deploy-nas.ps1` ships `deploy/certs/` + `deploy/Caddyfile` automatically when
they exist, so run the cert step before (or alongside) the deploy. The
`caddy:2-alpine` image ships inside the tar, so the NAS needs no Docker Hub
access.

## Deploy (SSH, one command)

```powershell
.\deploy-nas.ps1
```

Defaults to `admin@192.168.1.144:22`, project dir `/volume1/docker/family-board`,
photo mount `/volume1/photo/carousel` (DSM photo share). Override with
parameters, e.g.:

```powershell
.\deploy-nas.ps1 -NasHost 10.0.0.5 -NasPort 2222 -PhotoDir /volume1/photo/family
```

The script:

1. Builds `family-board:latest`, pulls `caddy:2-alpine`, saves
   `deploy/family-board.tar` (same steps as `.\deploy.ps1`).
2. Uploads the tar, `docker-compose.nas.yml`, the deploy script, and — if the
   certs exist — the certs bundle, to the NAS in a single `scp`.
3. Runs the deploy script on the NAS under `sudo`: creates the photo folder if
   missing, moves the files into the project dir, `docker load`s the tar,
   removes any legacy Container Manager containers, and recreates the stack
   with `docker compose up -d --remove-orphans`.

Authentication: the script asks for the NAS password **once** at the start and
holds it in memory, reusing it for the `scp` upload, the `ssh` session, and the
remote `sudo` — no other prompts. Windows OpenSSH can't read a password from
stdin, so ssh/scp fetch it from a small helper program via `SSH_ASKPASS`
(forced with `SSH_ASKPASS_REQUIRE=force`; needs OpenSSH ≥ 8.4, built into
Windows 10+), and the remote `sudo` reads it from stdin via `sudo -S`. The
helper contains no secret, and nothing is written to disk or to the NAS.

**Takeover:** the script removes the legacy GUI containers `family-board` /
`family-board-caddy` (the names the old Container Manager project used) before
recreating, so the CLI stack owns ports 8080/8443. Once you've migrated, delete
the old GUI project in Container Manager — it won't come back.

The app answers at `http://<nas>:8080`; the PWA front is at `https://<nas>:8443`.
The `data/` folder (SQLite) and the photos live in mounted volumes and survive
restarts and redeploys.

## Install on the phone (Android PWA)

1. Copy `deploy/rootCA.pem` to the phone (email/File Station/USB) and install
   it: Settings → Security → Install a certificate → **CA certificate**.
   Chrome then trusts the NAS cert — no warnings.
2. Open `https://192.168.1.144:8443` in Chrome → the **Install app** prompt
   appears (manifest, icons, and service worker are already in the build).
3. The installed app runs standalone and keeps its offline shell cache via
   the existing service worker. Every network attempt the worker makes is
   time-boxed (~3 s), so when the NAS is unreachable the cached shell and
   last `/api/state` snapshot serve the app within seconds instead of the
   launch hanging on the dead network behind the splash screen.

Cert renewal (before the leaf lapses, ~every 2 years): re-run `.\deploy-cert.ps1`,
then `.\deploy-nas.ps1` (it re-ships the certs). Phones need nothing — the CA
(10 years) is unchanged.

## Updates

Just re-run `.\deploy-nas.ps1`. It rebuilds, re-ships, re-imports, and recreates
the containers; the SQLite DB and photos survive in the mounted volumes.

Clients pick up the new UI on their next **normal** reload: the service worker
is network-first for the app shell, so the freshly deployed `index.html`
replaces the cached one (the cache fallback only kicks in when the NAS is
unreachable or a fetch exceeds the worker's ~3 s deadline). Only `2xx`
responses are cached, so the offline fallback always holds a usable shell
and state snapshot. The worker script is re-checked on every navigation, so phones
and the kiosk self-update without unregistering anything. A hard reload
(Ctrl+F5) bypasses the service worker for that single load only — it is a
testing tool, not the update path.

## Legacy GUI flow (fallback)

If you'd rather avoid SSH, the old manual flow still works. `.\deploy.ps1`
builds the tar only; upload `deploy/family-board.tar` via File Station into
`docker/family-board/`, then in Container Manager import it (Image tab → Action
→ Import — importing through the Container tab fails with "No command
specified") and run it as a project using the repo's `docker-compose.nas.yml`
(with `PHOTO_DIR` set to your photo folder). Ship `deploy/certs/` +
`deploy/Caddyfile` alongside it, or the caddy container crash-loops. The
`.\deploy-nas.ps1` script automates all of this and is the recommended path.

## Resource guardrails

- `NODE_OPTIONS: --max-old-space-size=256` — caps the V8 heap so Node never
  grabs a large one on a small machine.
- `mem_limit: 300m` — legacy key, honored by plain Compose and Container
  Manager (`deploy.resources` is Swarm-only syntax and ignored otherwise).
- Caddy's `mem_limit: 64m` — the TLS proxy is tiny next to the app.
