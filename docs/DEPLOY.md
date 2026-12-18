# Deploying to the NAS

The image is built on the dev machine and shipped to the NAS as a tar via
File Station. On the NAS, Container Manager imports the tar and runs it as a
project — no SSH, no registry, no scheduled tasks. (Container Manager has no
Dockerfile build feature, and the frontend build stage would spike past 1 GB
of RAM anyway.)

## Build (dev machine)

Run the top-level script — it builds the image and writes the tar into the
gitignored `deploy/` folder:

```powershell
.\deploy.ps1
```

(Equivalent manual steps: `docker build -t family-board:latest -f backend/Dockerfile .`,
then `docker pull caddy:2-alpine`, then
`docker save -o deploy/family-board.tar family-board:latest caddy:2-alpine`.)

## Ship to the NAS

In File Station, upload `deploy/family-board.tar` to `docker/family-board/`.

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

Ship `deploy/certs/` and `deploy/Caddyfile` via File Station into
`docker/family-board/` (so the NAS has `/volume1/docker/family-board/certs/`
and `/volume1/docker/family-board/Caddyfile`). The `caddy:2-alpine` image
ships inside the tar, so the NAS needs no Docker Hub access.

## First run (Container Manager, all GUI)

1. **Image** tab → Action → **Import** → Add from file → pick
   `/volume1/docker/family-board/family-board.tar` (on the NAS). One import
   brings in both `family-board:latest` and `caddy:2-alpine`.
   Import via the *Image* tab — importing through the *Container* tab fails
   with "No command specified".
2. **Project** tab → **Create**:
   - Name: `family-board`, Path: `/volume1/docker/family-board`
   - Source — paste (absolute paths, so no `.env` is needed):

   ```yaml
   services:
     family-board:
       image: family-board:latest
       container_name: family-board
       ports:
         - "8080:8080"          # change the host side if 8080 is taken
       environment:
         PORT: "8080"
         DB_PATH: /data/family-board.db
         PHOTO_DIR: /photos
         STATIC_DIR: /app/static
         NODE_OPTIONS: "--max-old-space-size=256"
       volumes:
         - ./data:/data
         - /volume1/photos/carousel:/photos:ro   # your photo folder
       mem_limit: 300m
       restart: unless-stopped
     # TLS front so phones can install the app as a PWA (Chrome requires
     # HTTPS). Needs deploy/certs/ + Caddyfile uploaded first.
     caddy:
       image: caddy:2-alpine
       container_name: family-board-caddy
       ports:
         - "8443:8443"
       volumes:
         - ./certs:/certs:ro
         - ./Caddyfile:/etc/caddy/Caddyfile:ro
       mem_limit: 64m
       restart: unless-stopped
   ```

   (Run the cert step first — without `certs/` and `Caddyfile` the caddy
   container crash-loops. The app itself keeps answering plain HTTP on 8080
   for the kiosk.)

3. Finish the wizard, start the project. The app answers at
   `http://<nas>:8080`; the PWA front is at `https://192.168.1.144:8443`.
   The `data/` folder (SQLite) is created inside the
   project directory and survives restarts.

## Install on the phone (Android PWA)

1. Copy `deploy/rootCA.pem` to the phone (email/File Station/USB) and install
   it: Settings → Security → Install a certificate → **CA certificate**.
   Chrome then trusts the NAS cert — no warnings.
2. Open `https://192.168.1.144:8443` in Chrome → the **Install app** prompt
   appears (manifest, icons, and service worker are already in the build).
3. The installed app runs standalone and keeps its offline shell cache via
   the existing service worker.

Cert renewal (before the leaf lapses, ~every 2 years): re-run `.\deploy-cert.ps1`, re-upload `certs/` +
`Caddyfile`, restart the caddy container. Phones need nothing — the CA
(10 years) is unchanged.

## Updates (all GUI)

1. Run `.\deploy.ps1` on the dev machine; overwrite `family-board.tar`
   via File Station.
2. Container Manager → Image → Action → **Import** — same tar; it replaces
   the `family-board:latest` tag.
3. Project → `family-board` → Details → **YAML Configurations** → deploy.
   Compose detects the new image and recreates the container; the SQLite DB
   and photos survive in the mounted volumes.

## Resource guardrails

- `NODE_OPTIONS: --max-old-space-size=256` — caps the V8 heap so Node never
  grabs a large one on a small machine.
- `mem_limit: 300m` — legacy key, honored by plain Compose and Container
  Manager (`deploy.resources` is Swarm-only syntax and ignored otherwise).
- Caddy's `mem_limit: 64m` — the TLS proxy is tiny next to the app.
