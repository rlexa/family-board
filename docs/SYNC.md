# Sync protocol

## Goal

The NAS must not be polled aggressively. Every client holds **one SSE
connection** to `/api/events`. The server pushes `changed` pings after any
mutation; the client then performs a single conditional fetch of `/api/state`
(`ETag`/`If-None-Match` → `304` when unchanged). Additional refreshes happen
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
- Ops are applied in receipt order inside one transaction.
- The response reports `applied` / `rejected` lists; rejected ops surface a
  toast ("your change could not be saved").

### Conflict semantics: last-sync-wins

Deliberately simple: the server is authoritative once online, and a queued op
that arrives after another device's edit has already been applied simply
overwrites it. True cross-device last-write-wins by timestamp would require
synchronized clocks (NTP on every device); it is a possible upgrade, noted
here but not implemented. For family-scale usage (edits are rare, mostly on
different items) this is acceptable.

### Deletes and tombstones

Deletes set `items.deleted = 1` instead of removing the row, so other clients
learn about the deletion through `/api/state`. Tombstones are kept forever
(fine at family scale).

## Recurrence

The `RecurrenceDto` contract schema is stored as a JSON string on the item:

```json
{ "freq": "daily" | "weekly" | "monthly" | "yearly",
  "interval": 1, "byDow"?: 0-6, "byDom"?: 1-31 }
```

Occurrences are expanded **client-side** (`core/recurrence.ts`) for the board
views. Edits apply to a **single occurrence** only; series-wide editing is not
implemented. Completing a recurring item sets `completed_at` on the base item
(a v1 simplification — per-occurrence completion is a future upgrade).

## Identity

No auth (LAN-only). Clients pick a profile by name; `person_id` on items is a
reference to `members`. Anyone on the LAN can edit as anyone — acceptable at
home, but auth must be added before any internet exposure.
