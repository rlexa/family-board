# AGENTS.md — guidance for coding agents

## Project shape

- `backend/` — TypeScript + Fastify + better-sqlite3. ESM (`"type": "module"`),
  NodeNext module resolution. Entry: `backend/src/index.ts`.
- `frontend/` — Angular (standalone components, signals). Entry: `frontend/src/main.ts`.
- `kiosk/` — Raspberry Pi wall-display setup (shell + systemd unit). No build step.
- `docs/` — architecture and sync protocol docs. Keep them updated when the
  API or sync semantics change.

## Conventions

- **ESM everywhere.** Backend imports use `.js` extensions in source
  (`import { x } from "./db.js"`).
- **SQLite via better-sqlite3**, synchronous API, WAL mode. All writes go
  through `backend/src/db.ts` helpers so the `state_version` bump + SSE
  broadcast stay consistent. Never write to SQLite outside those helpers.
- **State versioning**: every mutation increments `meta.state_version` and
  broadcasts `changed` on SSE. Clients refetch `/api/state` conditionally.
  Keep this invariant intact — the whole sync model depends on it.
- **Sync ops are idempotent**: each op has a UUID `opId`; the `applied_ops`
  table dedupes. Never apply an op twice.
- **API contract**: `backend/openapi.yaml` is the single source of truth for
  the API. Every object schema in the contract carries the `Dto` suffix — in
  the contract and in both sides' generated types — to keep DTO boundaries
  and JSON adaptability visible. String-union aliases (`ItemType`,
  `SyncOpKind`, `Timestamp`) keep their plain names.
- **Code generation**: both sides generate from the contract via `npm run
  openapi` (also run via `postinstall`): the frontend uses ng-openapi-gen
  (`frontend/generated-sources/`), the backend uses openapi-typescript
  (`backend/src/generated/schema.d.ts`). Generated sources are gitignored,
  must never be committed or hand-edited — regenerate after contract changes.
  Backend imports go through the facade `backend/src/types.ts` (thin named
  aliases over the generated schema). The frontend imports the generated
  models directly from `frontend/generated-sources/` — no facade — always
  with `import type { ... }` so the generated files are erased at runtime and
  optionally not bundled at all.
  Dockerfile stages copy `openapi.yaml` before `npm ci` so postinstall
  generation works in-image.
- **Frontend state**: signals-based store (`frontend/src/app/core/store.ts`)
  hydrated from `/api/state`; all writes go through the IndexedDB change queue
  (`sync.service.ts`) — components must not call mutating REST endpoints
  directly except for initial seeding/testing helpers.
- **No aggressive polling**: the client refreshes on SSE ping, on wake/touch,
  and on app focus only. Do not add `setInterval` polling of `/api/state`.
- **RxJS combining**: always replace raw `combineLatest` with
  `combineLatestInObject` (`frontend/src/app/shared/rxjs/combine-latest-in-object.ts`) —
  named keys give source-to-target naming safety and keep per-key value
  types via `ObservedValueOf`. Raw `combineLatest` is allowed only in the
  rare case where the result is used as an array itself (e.g. homogeneous
  sources consumed via `array.map`); even positional tuples should get
  named keys instead.
- **Frontend styling**: follow `frontend/STYLING.md` — SCSS everywhere, `fb-`
  prefix on global styles, semantic color tokens (no hardcoded hex),
  declarative `fb-*` layout utility classes, and SCSS nesting that mirrors
  the template.
- **Angular components**: follow `frontend/ANGULAR.md` — templates in
  `.component.html` via `templateUrl`, no `standalone: true` (default),
  decorator order selector/template/style → imports → providers → host;
  template-used members `protected`, class-only members `private` (no `public`
  except bound inputs/outputs); injected services are always `private` —
  templates reach their API through `protected readonly` mirror fields
  (`store.members()` becomes a local `members()`); return types inferred; class
  members bucketed: injects (sorted) → inputs → outputs → host queries →
  readonly → non-readonly → computed → constructor → lifecycle → methods;
  interface members and object-literal keys sorted alphabetically.
- **No function calls in templates** (OnPush components): compute the value as
  an `@let` template variable if it is simple, pass a component method to the
  `fbApply` pipe, or add a dedicated pipe under
  `frontend/src/app/shared/pipe/` when the functionality is shared. See
  `frontend/ANGULAR.md` section 11.
- **Zoneless + OnPush**: the app runs zoneless (no zone.js, no zone provider);
  components use the v22 default `OnPush` — never annotate `changeDetection`
  (never `Eager`). See `frontend/ANGULAR.md` section 11.

## Library documentation

- **Context7 first**: the `context7` MCP is enabled for this project. Before
  writing code that uses a library, framework, SDK, API, CLI tool, or cloud
  service — and before stating any fact about one (its API, options, defaults,
  limits, versions, supported features) — look it up in Context7 first.
  Prefer it over web search for library docs; training data may be out of date.
  This applies even to short or simple questions and well-known libraries,
  unless the lookup has already been done in this conversation.
- **Skip it** when the task needs only APIs already present in the code, docs
  the user pasted or that were already fetched here, general concepts and
  design patterns, or plain shell/git commands.
- If Context7 is unavailable, has no match, or errors, answer without it and
  say what wasn't checked.

## Testing

- Backend: `npm test` in `backend/` (node:test + supertest-style fetch against
  an ephemeral app). Keep tests hermetic: set `DB_PATH` to a temp file.
- Frontend: `npm test` (vitest via `@angular/build:unit-test`) and
  `npm run build` must pass; `npm run format:check` for formatting.
- E2E: `cd e2e && npm test` (Playwright + playwright-bdd against the
  production-shaped server; needs `frontend/dist` built first — see
  `docs/E2E.md`). Feature changes and new features must be checked for E2E
  coverage: add or update scenarios in `e2e/features/*.feature` with matching
  steps and page objects. Presentation-only changes that don't alter behavior
  or selectors don't need E2E edits.
- Local verification after backend or frontend changes: after every backend- or
  frontend-related change, re-deploy Docker (`docker compose up -d --build` from
  the repo root) so the locally-built UI served behind the backend proxy
  (http://localhost:8080) can be tested immediately. The single `family-board`
  container serves the API and the built frontend (`frontend/dist` → `/static`),
  so a frontend change needs the same redeploy — backend stages stay cached and
  only the frontend build re-runs. After redeploying, prove the fresh bundle is
  what is served before trusting the UI: the hashed asset names in the
  container's `/app/static/index.html` must match those in `frontend/dist/browser`
  (and for a style/logic change, confirm the rule actually appears in the served
  bundle). Docker layer caching can silently keep a stale `/static`, so a matching
  hash — not a "Running" status — is the evidence the new code is live.

## Things to be careful about

- Recurrence: occurrences are expanded client-side (see
  `frontend/src/app/core/recurrence.ts`). Series edits are single-occurrence
  only for now — do not implement series-wide edits without updating
  `docs/SYNC.md`.
- Photos: filenames from `PHOTO_DIR` must be sanitized (no path traversal) in
  `backend/src/routes/photos.ts`.
- LAN-only, no auth: profiles are picked by name. Do not add internet-facing
  assumptions; if remote access is ever needed, auth must come first.
