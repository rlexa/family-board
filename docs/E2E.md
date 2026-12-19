# E2E / BDD system tests (`e2e/`)

Playwright + playwright-bdd scenario tests against the **production shape**:
the backend serves the built frontend from `STATIC_DIR` on one port, exactly
like the Docker image. Tests never import across package boundaries — the
backend runs as a spawned child process, and the test surface talks to it over
HTTP.

## Running

```bash
cd frontend && npm run build      # required: the launcher fail-fasts without dist/browser
cd e2e
npm install                       # postinstall generates test-schema.d.ts from the contract
npm test                          # bddgen + playwright test (Chromium, workers=1)
npm run report                    # opens the HTML overview report in a browser
```

`npm test` starts the server itself (`webServer: tsx scripts/start-server.ts`,
`reuseExistingServer: false`). The launcher:

- picks a run-scoped temp `DB_PATH` / `PHOTO_DIR` (cleaned up on exit),
- writes three placeholder JPEGs with descending mtimes (deterministic
  slideshow order: `photo-a.jpg`, `photo-b.jpg`, `photo-c.jpg`),
- spawns the backend with `PORT=8901`, `HOST=127.0.0.1`, `TEST_SEED=1`,
  `STATIC_DIR=frontend/dist/browser`,
- exits with a clear message if `frontend/dist/browser/index.html` is missing.

## Test-only API surface

`backend/openapi.test.yaml` extends the product contract (`openapi.yaml` is
never touched) with a single test route:

- `POST /test/seed` — wipes all rows and seeds members/tags/items in one
  transaction; `state_version` bumps once and the SSE `changed` broadcast
  fires once. Only registered when `TEST_SEED=1` (see `backend/src/config.ts`).

The e2e package generates its own types from that contract
(`npm run openapi` → `generated/test-schema.d.ts`, gitignored). The seed
fixture wipes eagerly at setup, so every scenario starts from a known state.

## Structure

```
e2e/
├── features/            # Gherkin scenarios (board, items, tags, members,
│                        #   settings, photos, sync, recurrence)
├── steps/               # step definitions + fixtures.ts (extended `test`)
│   ├── fixtures.ts      # clock install, seed fixture, page objects, createBdd
│   ├── seed.ts          # DataTable → seed payload builders
│   ├── api.ts           # fetchItems / findItem / fetchSnapshot helpers
│   ├── queue.ts         # reads the IndexedDB ops store directly
│   └── pages/           # page objects (board, edit dialog, members, settings…)
├── scripts/start-server.ts
├── generated/           # bddgen specs + test-schema.d.ts (gitignored)
└── playwright.config.ts
```

## Key conventions

- **Frozen clock**: the `page` fixture installs `page.clock` at a fixed Berlin
  wall time (`2026-12-16T09:00:00Z` = 10:00 local, day scenarios; the night
  scenario re-installs `21:00Z` = 22:00 local and reloads). Time-dependent UI
  (today/upcoming columns, night mode, slideshow ticks) is deterministic.
- **Toasts** auto-remove after 5 s of real time — assert promptly. A toast
  only fires on server `rejected` entries or an IndexedDB write failure, never
  on a network drain failure.
- **Sync dedupe**: the "record the drained sync request" step intercepts the
  POST and records the `{deviceId, ops}` body verbatim; the replay step
  re-posts it and asserts the backend reports the opIds as `applied` without
  re-running them (item `updated_at` must stay put).
- **No frontend edits**: tests use existing `data-testId` attributes and
  accessible roles/text; the product contract and UI behavior are untouched.
- `workers: 1` — scenarios share the single server and its queue state.

See `docs/ARCHITECTURE.md` (test-surface section) for how the seed route fits
into the backend.