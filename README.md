# Family Board

A self-hosted family wall hub: todos, calendar events, and a dashboard on a
wall-mounted touchscreen, with per-person views and free-form tags. Photos
rotate on the screen when it is idle.

- **Backend**: TypeScript + Fastify + SQLite, runs in Docker on a Synology NAS.
- **Frontend**: Angular PWA (offline-first: writes are queued in IndexedDB and
  synced when the server is reachable).
- **Wall display**: Raspberry Pi + 10"+ HDMI touchscreen running Chromium in
  kiosk mode.
- **Sync**: server-push over SSE + conditional delta fetches — the NAS is never
  polled aggressively. One long-lived connection per client.

## Quick start (development)

```bash
# backend (serves API; point STATIC_DIR at frontend/dist/browser or use the dev proxy)
cd backend
npm install
npm run dev          # http://localhost:8080

# frontend
cd frontend
npm install
npm start            # http://localhost:4200 (loads .env; proxies /api to API_PORT, default :8080)
```

## Production (Synology / any Docker host)

```bash
docker compose up -d --build
```

On the NAS the image is built on the dev machine and shipped over SSH with
`.\deploy-nas.ps1`, which imports the tar and recreates the Compose stack — see
`docs/DEPLOY.md`. Phones install the app as a PWA over HTTPS (a Caddy container
fronts the app on `https://<nas>:8443` with a locally trusted cert — same doc).

Environment (docker-compose.yml / .env):

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | HTTP port (API + PWA) |
| `DB_PATH` | `/data/family-board.db` | SQLite file |
| `PHOTO_DIR` | `/photos` | Folder of photos for the idle slideshow |
| `STATIC_DIR` | `../frontend/dist/browser` | Built Angular app to serve |

Mount your NAS photo folder read-only at `/photos`.

## Wall display (Raspberry Pi)

See [`kiosk/README.md`](kiosk/README.md) for the setup script and systemd unit.
The Pi is a thin client: Chromium `--kiosk --app=http://<nas>:8080`.

## API overview

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/state` | GET | Full snapshot; `ETag`-based, `304` when unchanged |
| `/api/events` | GET (SSE) | Push `changed` pings; client refetches `/api/state` |
| `/api/sync` | POST | Batch of queued client ops (idempotent by `opId`) |
| `/api/items`, `/api/members`, `/api/tags` | CRUD | Direct REST edits (also used by tests) |
| `/api/photos`, `/api/photos/:file` | GET | Slideshow photo list + files |
| `/test/seed` | POST | Test-only wipe+seed (enabled with `TEST_SEED=1`) |

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and
[`docs/SYNC.md`](docs/SYNC.md) for details, and [`docs/E2E.md`](docs/E2E.md)
for the BDD system tests (`cd e2e && npm test`, needs `frontend/dist` built;
`npm run report` opens the HTML overview report afterwards).
