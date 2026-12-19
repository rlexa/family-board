# Architecture

## Overview

```
Synology (Docker container)                Wall: Raspberry Pi + 10" screen
┌──────────────────────────────┐          ┌───────────────────────────────┐
│ Fastify + SQLite             │  LAN     │ Chromium --kiosk              │
│  ├ GET  /api/state (ETag)    │◄────────►│   └ Angular PWA (offline-first)│
│  ├ POST /api/sync (op batch) │  SSE     │       idle → photo slideshow   │
│  ├ GET  /api/events (SSE)    │          │       night → dimmed clock     │
│  ├ CRUD /api/{items,members, │          └───────────────────────────────┘
│  │         tags,substeps}    │                 ▲
│  ├ GET  /api/photos[/:file]  │                 │
│  └ static Angular build      │      phones (same PWA, add-to-home-screen)
└──────────────────────────────┘
```

One container serves both the API and the built PWA on a single port
(`8080`). No reverse proxy is required — the port is exposed directly, which
also keeps SSE streaming unbuffered.

## Backend (`backend/`)

- **Fastify 5 + better-sqlite3** (WAL mode). ESM, NodeNext.
- All mutations funnel through `src/db.ts` helpers; each mutation runs inside
  `transaction()`, which bumps `meta.state_version` once. Routes then broadcast
  `changed` on the in-process SSE hub (`src/sse.ts`).
- Tables: `meta`, `members`, `tags`, `items` (with tombstones via `deleted`),
  `substeps`, `item_tags`, `applied_ops`.
- Photo scanning: `PHOTO_DIR` is re-scanned on startup and every
  `PHOTO_SCAN_INTERVAL_MS` (default 5 min) — a slow interval, not a filesystem
  watch. Filenames are sanitized against path traversal.
- API contract: the hand-authored spec (`backend/openapi.yaml`) is served at
  `/api/openapi.yaml` / `/api/openapi.json` on non-prod starts only
  (`NODE_ENV !== "production"`; prod images set `production`, so the routes
  are never registered). Tests enforce spec/route parity both ways.

### Test surface (`e2e/`)

BDD system tests (Playwright + playwright-bdd) run the backend in production
shape — serving the built frontend on one port — as a spawned child process.
The test-only contract `backend/openapi.test.yaml` adds `POST /test/seed`
(wipe + seed in one transaction, single `state_version` bump and SSE
broadcast), registered only when `TEST_SEED=1`. Details in `docs/E2E.md`.

## Frontend (`frontend/`)

- **Angular** (standalone components, signals). Built PWA served by the backend
  in production; `ng serve` with a proxy in development.
- State lives in a signals-based store (`core/store.ts`) hydrated from
  `/api/state`. **All writes go through the IndexedDB change queue**
  (`core/sync.service.ts`) — components never mutate via REST directly.
- The read path lives in `di/` tokens: `DiServerEvents` (SSE lifecycle),
  `DiStateReload` (when to refetch), `DiStateRequest` (conditional ETag
  fetch). Refresh triggers: SSE `changed` event, app focus/visibility, user
  interaction (wake/touch), and a ~10-minute safety-net refresh while SSE is
  down. No aggressive polling of `/api/state`.

## Wall display (`kiosk/`)

Raspberry Pi (4/5) + 10"+ 1080p HDMI touchscreen. Chromium `--kiosk --app=`
pointing at the NAS, autostarted by a systemd unit with a restart watchdog.
Idle/night behavior is implemented in the PWA itself (no motion sensor).

## Deployment

The image is built on the dev machine, shipped to the NAS as a tar via File
Station, and imported + run through Container Manager's GUI (Image → Import,
Project with a compose YAML — no builds or scheduled tasks on the NAS).
Volumes: `./data` for SQLite, a NAS photo folder mounted read-only at
`/photos`. See `docs/DEPLOY.md`.
