# Sync protocol

## Goal

The NAS must not be polled aggressively. Every client holds **one SSE
connection** to `/api/events`. The server pushes `changed` pings after any
mutation; the client then performs a single conditional fetch of `/api/state`
(`ETag`/`If-None-Match` → `304` when unchanged). Reload triggers (SSE pings,
focus/visibility wakes, post-drain refetches) are **debounced (~250 ms)** so a
burst of them collapses into one fetch. The ETag is **session-only** —
never persisted across reloads, because a cold store cannot honour a 304;
every fresh page load pays one full snapshot fetch. Additional refreshes happen
only on app focus and on user wake/touch. Safety net: if SSE is down, one
refresh per ~10 minutes max.

## Offline-first writes

Every client-side mutation is appended to an **IndexedDB change queue**
(`core/sync.service.ts`) with a UUID `opId`. The UI updates optimistically.
A sync worker drains the queue whenever the server is reachable:

```
POST /api/sync
{ deviceId, ops: [{ opId, kind, payload, clientTs? }] }
```

- Ops are **idempotent**: `applied_ops` dedupes by `opId`, so retried batches
  never double-apply.
- Ops are applied in receipt order inside one transaction. The client drains
  its queue **sorted by `clientTs`** — a strictly increasing per-enqueue
  timestamp (same-millisecond enqueues bump past the previous one) — so the
  wire order reproduces the enqueue order. This is what keeps dependent ops
  valid: a `substep.upsert` must not overtake its `item.upsert`, whose FK the
  server would reject. The server itself never reorders a batch.
- The response reports `applied` / `rejected` lists; applied and rejected ops
  are both deleted from the queue. Rejected ops surface a toast ("your change
  could not be saved") — see *Validation rejections* below for why they are
  dropped rather than retried.

### Validation rejections

Some ops are refused rather than applied when they would break an invariant —
e.g. `member.upsert` whose name is already carried by **another** member
(case-insensitive; re-asserting a member's own name stays legal). Rejected ops
land in `rejected[]` with a `reason` string; the toast fires and the op is
**dropped from the queue**.

A rejected op is deterministically invalid — the client never rewrites it, so
keeping it would re-fail on every retry forever (e.g. an op kind an older
server doesn't know yet, or a duplicate member name). When frontend and backend
are out of sync (unknown op kind) they cannot sync correctly anyway, so a
permanently rejected op would only pollute the queue. Dropping it keeps the
queue honest; the toast tells the user the change was not saved. Member names
are therefore unique server-side; the add-member modal also guards duplicates
client-side for immediate feedback.

### Conflict semantics: last-sync-wins

Deliberately simple: the server is authoritative once online, and a queued op
that arrives after another device's edit has already been applied simply
overwrites it. True cross-device last-write-wins by timestamp would require
synchronized clocks (NTP on every device); it is a possible upgrade, noted
here but not implemented. For family-scale usage (edits are rare, mostly on
different items) this is acceptable.

### Deletes and tombstones

Item deletes set `items.deleted = 1` instead of removing the row, so other
clients learn about the deletion through `/api/state`. Tombstones are kept
forever (fine at family scale).

`member.delete` is different: it **hard-deletes** the member and every item
they own (substeps and tag links cascade with the item rows). No tombstone is
left for member-owned items — the client store mirrors the cascade locally, so
the deleted items disappear from all views without a tombstone round-trip.
Unassigned items (`person_id = NULL`) and other members' data are untouched.
The op stays idempotent: replaying it for an unknown id is a no-op.

Note on multi-member events: `items.person_id` is a single column (with
`ON DELETE SET NULL` for item deletes), so an item can only ever have one
owner. "Events shared between several members" cannot exist in this schema and
is not a deletion concern.

## Aufgabe ordering (`items.priority`)

The board's Aufgaben bucket — live items with `type = 'todo'` **or** no due
date — is ordered by an integer `items.priority` column, not by title.

- **New items append at the bottom**: `priority = max(bucket) + 1` (0 when the
  bucket is empty). The client computes the same formula for optimistic inserts
  and `item.upsert` carries it; the server auto-assigns the same value when the
  payload omits `priority`, so both sides stay consistent.
- **Colliding insert priorities are sanitized**: two offline devices can both
  compute the same `max(bucket) + 1` and send it. When an `item.upsert` would
  put a bucket item at a priority another live bucket item already holds —
  including edits that convert an event into a bucket item — the server
  reassigns it to `max(bucket) + 1` instead. The sender's optimistic preview
  may briefly differ and self-heals on the next refetch.
- **`item.move`** carries `{ id, direction: 'up' | 'down' }`. The server
  recomputes bucket adjacency at apply time (inside the batch transaction) and
  swaps the priorities of the item and its neighbour. Moves of unknown,
  deleted, or non-bucket ids — and moves at a bucket edge — are applied as
  no-ops (still marked `applied`, like `member.delete` replays), never
  rejected.
- The client mirrors this: it swaps the neighbour's priority locally via two
  `item.upsert`s and enqueues the single `item.move`, so the optimistic UI and
  the server agree on ordering.

**Concurrency**: simultaneous moves from two devices follow the general
receipt-order last-sync-wins rule above. Because adjacency is recomputed at
apply time, a move that arrives after another device's change is applied
against the *current* bucket — the swap target may differ from what the
sending device saw, but priorities stay unique and the order remains coherent.
Uniqueness also holds for concurrent inserts: client-computed priorities can
collide across offline devices, and the sanitization above keeps the bucket
free of duplicates, so moves never degenerate into equal-value no-ops.

## Recurrence

The `RecurrenceDto` contract schema is stored as a JSON string on the item:

```json
{ "freq": "daily" | "weekly" | "monthly" | "yearly",
  "interval": 1, "byDow"?: 0-6, "byDom"?: 1-31 }
```

Occurrences are expanded **client-side** (`core/recurrence.ts`) for the board
views. Occurrence rows render the **base item**, and the board's edit action
enqueues `item.upsert` against it — so editing a recurring entry is
**series-wide**: every occurrence of the series changes together. Per-occurrence
editing is not implemented. Completing a recurring item sets `completed_at` on
the base item (a v1 simplification — per-occurrence completion is a future
upgrade).

## Identity

No auth (LAN-only). Clients pick a profile by name; `person_id` on items is a
reference to `members`. Anyone on the LAN can edit as anyone — acceptable at
home, but auth must be added before any internet exposure.
