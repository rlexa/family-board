# Deploying to the NAS

The runtime container is tiny (idle RSS ~40 MB, heap capped at 256 MB via
`NODE_OPTIONS`), so it runs comfortably on a 1 GB Synology. **Do not build
the image on the NAS**: the frontend build stage (`npm ci` + `ng build`)
spikes well past 1 GB and would OOM a small box. Build on a dev machine or
CI, then transfer the image.

## Build (dev machine)

```sh
docker compose build          # or: docker build -f backend/Dockerfile -t family-board .
```

The runtime stage prunes devDependencies (`npm prune --omit=dev`), so the
image carries only `dist/` + production deps (~44 MB of app code). Total
image size is ~380 MB — most of that is the `node:22-bookworm-slim` base,
which is fine on disk; only runtime RAM matters on a small box. (If disk
ever gets tight, an Alpine base would cut it roughly in half, but bookworm
is the safer choice for the better-sqlite3 native binding.)

## Transfer to the NAS

Option A — save/load over SSH:

```sh
docker save family-calendar-family-board:latest | ssh user@nas docker load
```

Option B — push to a registry the NAS can pull from, then
`docker compose up -d` with an `image:` instead of `build:`.

On the NAS, start with:

```sh
docker compose up -d          # no --build
```

Point `PHOTO_DIR` at the NAS photo folder (read-only mount) and keep
`./data` for the SQLite database.

## Resource guardrails

`docker-compose.yml` sets:

- `NODE_OPTIONS: --max-old-space-size=256` — caps the V8 heap so Node never
  tries to grab a large one on a small machine.
- `deploy.resources.limits.memory: 300M` — a runaway process can't take the
  NAS down. If your DSM's Compose version rejects `deploy` outside swarm
  mode, use the legacy `mem_limit: 300m` instead.

## Update flow

1. Bump the tag (or reuse `latest`) and rebuild off-NAS.
2. Transfer the image again (`docker save | ssh ... docker load`).
3. `docker compose up -d` on the NAS recreates the container; the SQLite
   DB and photos survive in the mounted volumes.
