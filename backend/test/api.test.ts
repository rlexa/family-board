import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ItemDto, MemberDto, SubstepDto, SyncOpDto } from "../src/types.js";

// Hermetic: temp DB before the app module reads config.
const tmp = mkdtempSync(path.join(tmpdir(), "family-board-test-"));
process.env.DB_PATH = path.join(tmp, "test.db");
process.env.PHOTO_DIR = tmp;
process.env.STATIC_DIR = path.join(tmp, "no-static");

const { buildServer } = await import("../src/index.js");
const { closeDb, transaction, wipeAll } = await import("../src/db.js");
const app = await buildServer();
await app.ready();

after(async () => {
  await app.close();
  closeDb();
  try {
    rmSync(tmp, { recursive: true, force: true });
  } catch {
    // Best effort: leftover temp files are harmless.
  }
});

test("health endpoint", async () => {
  const res = await app.inject("/api/health");
  assert.equal(res.statusCode, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
});

test("create member, item with substeps and tags via sync", async () => {
  const memberId = "m-1";
  const tagId = "t-1";
  const itemId = "i-1";

  const res = await app.inject({
    method: "POST",
    url: "/api/sync",
    payload: {
      deviceId: "test-device",
      ops: [
        { opId: "op-1", kind: "member.upsert", payload: { id: memberId, name: "Alex", color: "#e53e3d" } },
        { opId: "op-2", kind: "tag.upsert", payload: { id: tagId, name: "school", color: "#2f855a" } },
        {
          opId: "op-3",
          kind: "item.upsert",
          payload: { id: itemId, type: "todo", title: "Pack gym bag", person_id: memberId, tags: [tagId] },
        },
        { opId: "op-4", kind: "substep.upsert", payload: { itemId, title: "Shoes", position: 0 } },
      ],
    },
  });
  assert.equal(res.statusCode, 200);
  const body = await res.json();
  assert.equal(body.applied.length, 4);
  assert.equal(body.rejected.length, 0);

  const state = await (await app.inject("/api/state")).json();
  assert.equal(state.members.length, 1);
  assert.equal(state.tags.length, 1);
  assert.equal(state.items.length, 1);
  assert.equal(state.substeps.length, 1);
  assert.equal(state.itemTags.length, 1);
  assert.equal(state.items[0].person_id, memberId);
});

test("substep before its item is rejected — ops apply in receipt order", async () => {
  // Pins the contract the client relies on: a batch is applied in wire order,
  // so a substep op that overtakes its item.upsert hits the FK constraint.
  // The frontend therefore drains its queue sorted by clientTs (enqueue order).
  const itemId = "i-order";
  const res = await app.inject({
    method: "POST",
    url: "/api/sync",
    payload: {
      deviceId: "test-device",
      ops: [
        { opId: "op-order-sub", kind: "substep.upsert", payload: { itemId, title: "Too early", position: 0 } },
        { opId: "op-order-item", kind: "item.upsert", payload: { id: itemId, type: "todo", title: "Late item" } },
      ],
    },
  });
  assert.equal(res.statusCode, 200);
  const body = await res.json();
  assert.equal(body.applied.length, 1);
  assert.deepEqual(
    body.rejected.map((entry: { opId: string }) => entry.opId),
    ["op-order-sub"],
  );

  const state = await (await app.inject("/api/state")).json();
  assert.ok(state.items.some((item: { id: string }) => item.id === itemId), "item applied");
  assert.ok(!state.substeps.some((substep: { item_id: string }) => substep.item_id === itemId), "substep rejected");
});

test("sync ops are idempotent", async () => {
  const opId = "op-dup-1";
  const payload = {
    deviceId: "test-device",
    ops: [{ opId, kind: "item.upsert", payload: { id: "i-dup", type: "todo", title: "Dup" } },
            { opId, kind: "item.upsert", payload: { id: "i-dup", type: "todo", title: "Dup" } }],
  };
  const r1 = await app.inject({ method: "POST", url: "/api/sync", payload });
  assert.equal(r1.json().applied.length, 1);
  const r2 = await app.inject({ method: "POST", url: "/api/sync", payload });
  assert.equal(r2.json().applied.length, 1);

  const state = await (await app.inject("/api/state")).json();
  const dups = state.items.filter((i: { id: string }) => i.id === "i-dup");
  assert.equal(dups.length, 1);
});

test("invalid ops are rejected, not fatal", async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/sync",
    payload: {
      deviceId: "test-device",
      ops: [{ opId: "op-bad", kind: "item.upsert", payload: {} }],
    },
  });
  assert.equal(res.statusCode, 200);
  const body = await res.json();
  assert.equal(body.applied.length, 0);
  assert.equal(body.rejected.length, 1);
});

test("member names are unique case-insensitively", async () => {
  const sync = async (ops: SyncOpDto[]) => {
    const res = await app.inject({
      method: "POST",
      url: "/api/sync",
      payload: { deviceId: "test-device", ops },
    });
    assert.equal(res.statusCode, 200);
    return res.json();
  };

  const created = await sync([{ kind: "member.upsert", opId: "op-u-1", payload: { id: "m-u", name: "Unique" } }]);
  assert.equal(created.applied.length, 1);

  // Another member claiming the same name in a different case is rejected.
  const dup = await sync([{ kind: "member.upsert", opId: "op-u-2", payload: { id: "m-u2", name: "unique" } }]);
  assert.equal(dup.applied.length, 0);
  assert.equal(dup.rejected.length, 1);
  assert.equal(dup.rejected[0].reason, "member.upsert: name already taken");

  // Re-upserting the same member with its own (differently cased) name stays legal.
  const own = await sync([{ kind: "member.upsert", opId: "op-u-3", payload: { id: "m-u", name: "UNIQUE" } }]);
  assert.equal(own.applied.length, 1);

  // REST create refuses the collision with 409.
  const rest = await app.inject({ method: "POST", url: "/api/members", payload: { name: "UnIque" } });
  assert.equal(rest.statusCode, 409);

  // A second member exists so a rename can collide with someone else's name.
  const second = await sync([{ kind: "member.upsert", opId: "op-u-4", payload: { id: "m-u3", name: "Bob" } }]);
  assert.equal(second.applied.length, 1);

  // REST patch refuses renaming onto another member's name...
  const patchDup = await app.inject({ method: "PATCH", url: "/api/members/m-u", payload: { name: "Bob" } });
  assert.equal(patchDup.statusCode, 409);
  // ...but re-asserting its own name (any casing) stays legal.
  const patchOwn = await app.inject({ method: "PATCH", url: "/api/members/m-u", payload: { name: "unique" } });
  assert.equal(patchOwn.statusCode, 200);
});

test("member.delete cascades owned items, spares others", async () => {
  const memberId = "m-cascade";
  const otherId = "m-other";
  const sync = async (ops: SyncOpDto[]) => {
    const res = await app.inject({
      method: "POST",
      url: "/api/sync",
      payload: { deviceId: "test-device", ops },
    });
    assert.equal(res.statusCode, 200);
    return res.json();
  };

  await sync([
    { kind: "member.upsert", opId: "op-c-m1", payload: { id: memberId, name: "Cascade" } },
    { kind: "member.upsert", opId: "op-c-m2", payload: { id: otherId, name: "Other" } },
    {
      kind: "item.upsert",
      opId: "op-c-i1",
      payload: { id: "i-owned", type: "todo", title: "Owned", person_id: memberId },
    },
    { kind: "substep.upsert", opId: "op-c-s1", payload: { itemId: "i-owned", title: "Sub", position: 0 } },
    {
      kind: "item.upsert",
      opId: "op-c-i2",
      payload: { id: "i-unassigned", type: "todo", title: "Unassigned" },
    },
    {
      kind: "item.upsert",
      opId: "op-c-i3",
      payload: { id: "i-other", type: "todo", title: "Other's", person_id: otherId },
    },
  ]);

  const del = await sync([{ kind: "member.delete", opId: "op-c-del", payload: { id: memberId } }]);
  assert.equal(del.applied.length, 1);
  assert.equal(del.rejected.length, 0);

  const state = await (await app.inject("/api/state")).json();
  const memberIds = state.members.map((member: MemberDto) => member.id);
  assert.ok(!memberIds.includes(memberId), "deleted member is gone");
  assert.ok(memberIds.includes(otherId), "other member is untouched");

  const itemIds = state.items.map((item: ItemDto) => item.id);
  assert.ok(!itemIds.includes("i-owned"), "owned item cascade-deleted");
  assert.ok(itemIds.includes("i-unassigned"), "unassigned item untouched");
  assert.ok(itemIds.includes("i-other"), "other member's item untouched");

  const substepItemIds = state.substeps.map((substep: SubstepDto) => substep.item_id);
  assert.ok(!substepItemIds.includes("i-owned"), "substep cascaded with its item");

  // A fresh op for the already-deleted member is a no-op, still marked applied.
  const replay = await sync([{ kind: "member.delete", opId: "op-c-del-2", payload: { id: memberId } }]);
  assert.equal(replay.applied.length, 1);
  assert.equal(replay.rejected.length, 0);
});

test("state ETag returns 304 when unchanged", async () => {
  const first = await app.inject("/api/state");
  const etag = first.headers.etag;
  assert.ok(etag);
  const second = await app.inject({ method: "GET", url: "/api/state", headers: { "if-none-match": etag as string } });
  assert.equal(second.statusCode, 304);
});

test("photo route rejects path traversal", async () => {
  const res = await app.inject({ method: "GET", url: "/api/photos/..%2Fsecret.txt" });
  assert.equal(res.statusCode, 400);
});

test("photo route serves the file bytes, not the path", async () => {
  const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  writeFileSync(path.join(tmp, "pic.png"), bytes);
  const res = await app.inject("/api/photos/pic.png");
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["content-type"], "image/png");
  assert.deepEqual(res.rawPayload, bytes);
});

test("REST item CRUD + tombstone delete", async () => {
  const created = await app.inject({
    method: "POST",
    url: "/api/items",
    payload: { type: "event", title: "Dentist", due_at: "2026-12-20T09:00:00Z" },
  });
  assert.equal(created.statusCode, 201);
  const item = created.json();

  const patched = await app.inject({
    method: "PATCH",
    url: `/api/items/${item.id}`,
    payload: { title: "Dentist (rescheduled)" },
  });
  assert.equal(patched.json().title, "Dentist (rescheduled)");

  const deleted = await app.inject({ method: "DELETE", url: `/api/items/${item.id}` });
  assert.equal(deleted.statusCode, 200);

  const state = await (await app.inject("/api/state")).json();
  const tomb = state.items.find((i: { id: string }) => i.id === item.id);
  assert.equal(tomb?.deleted, 1);
});

// ---- Aufgabe priority ordering (item.move) ----

/** Hermetic start: the ordering tests assert absolute priorities. */
const resetDb = (): void => {
  transaction(() => wipeAll());
};

const syncOps = async (ops: SyncOpDto[]) => {
  const res = await app.inject({
    method: "POST",
    url: "/api/sync",
    payload: { deviceId: "test-device", ops },
  });
  assert.equal(res.statusCode, 200);
  return res.json();
};

const priorities = async (ids: string[]): Promise<Record<string, number>> => {
  const state = await (await app.inject("/api/state")).json();
  const out: Record<string, number> = {};
  for (const id of ids) {
    const item = state.items.find((i: ItemDto) => i.id === id);
    assert.ok(item, `item ${id} missing from state`);
    out[id] = item.priority;
  }
  return out;
};

test("new items are appended at the bottom of the bucket", async () => {
  resetDb();
  const res = await syncOps([
    { kind: "item.upsert", opId: "op-p-i1", payload: { id: "i-p1", type: "todo", title: "First" } },
    { kind: "item.upsert", opId: "op-p-i2", payload: { id: "i-p2", type: "todo", title: "Second" } },
    {
      kind: "item.upsert",
      opId: "op-p-i3",
      payload: { id: "i-p3", type: "event", title: "Dentist", due_at: "2027-01-01T09:00:00Z" },
    },
  ]);
  assert.equal(res.applied.length, 3);
  assert.equal(res.rejected.length, 0);

  const pri = await priorities(["i-p1", "i-p2", "i-p3"]);
  assert.equal(pri["i-p1"], 0, "first item starts at 0");
  assert.equal(pri["i-p2"], 1, "second item lands one past the bucket max");
  assert.equal(pri["i-p3"], 2, "scheduled events also get the bottom-slot priority");
});

test("item.move swaps adjacent bucket priorities", async () => {
  resetDb();
  await syncOps([
    { kind: "item.upsert", opId: "op-m-i1", payload: { id: "i-p1", type: "todo", title: "First" } },
    { kind: "item.upsert", opId: "op-m-i2", payload: { id: "i-p2", type: "todo", title: "Second" } },
  ]);

  const down = await syncOps([{ kind: "item.move", opId: "op-m-down", payload: { id: "i-p1", direction: "down" } }]);
  assert.equal(down.applied.length, 1);
  assert.equal(down.rejected.length, 0);

  let pri = await priorities(["i-p1", "i-p2"]);
  assert.equal(pri["i-p1"], 1);
  assert.equal(pri["i-p2"], 0);

  const up = await syncOps([{ kind: "item.move", opId: "op-m-up", payload: { id: "i-p1", direction: "up" } }]);
  assert.equal(up.applied.length, 1);

  pri = await priorities(["i-p1", "i-p2"]);
  assert.equal(pri["i-p1"], 0);
  assert.equal(pri["i-p2"], 1);
});

test("item.move no-ops for edge, unknown, scheduled and tombstoned items", async () => {
  resetDb();
  await syncOps([
    { kind: "item.upsert", opId: "op-n-i1", payload: { id: "i-p1", type: "todo", title: "First" } },
    { kind: "item.upsert", opId: "op-n-i2", payload: { id: "i-p2", type: "todo", title: "Second" } },
    {
      kind: "item.upsert",
      opId: "op-n-i3",
      payload: { id: "i-p3", type: "event", title: "Dentist", due_at: "2027-01-01T09:00:00Z" },
    },
  ]);

  // Top-of-bucket item: moving up changes nothing, still marked applied.
  const edge = await syncOps([{ kind: "item.move", opId: "op-m-edge", payload: { id: "i-p1", direction: "up" } }]);
  assert.equal(edge.applied.length, 1);
  assert.equal(edge.rejected.length, 0);

  // Unknown id: applied no-op.
  const unknown = await syncOps([{ kind: "item.move", opId: "op-m-unknown", payload: { id: "i-nope", direction: "down" } }]);
  assert.equal(unknown.applied.length, 1);
  assert.equal(unknown.rejected.length, 0);

  // Scheduled event: outside the bucket, so a move is a no-op.
  const scheduled = await syncOps([{ kind: "item.move", opId: "op-m-sched", payload: { id: "i-p3", direction: "up" } }]);
  assert.equal(scheduled.applied.length, 1);
  assert.equal(scheduled.rejected.length, 0);

  // Tombstoned item: no-op too.
  const del = await syncOps([{ kind: "item.delete", opId: "op-m-del", payload: { id: "i-p3" } }]);
  assert.equal(del.applied.length, 1);
  const tomb = await syncOps([{ kind: "item.move", opId: "op-m-tomb", payload: { id: "i-p3", direction: "up" } }]);
  assert.equal(tomb.applied.length, 1);
  assert.equal(tomb.rejected.length, 0);

  // Bucket order is untouched: i-p1 stays first, i-p2 second.
  const pri = await priorities(["i-p1", "i-p2"]);
  assert.equal(pri["i-p1"], 0);
  assert.equal(pri["i-p2"], 1);
});

test("item.move rejects missing id and bad direction", async () => {
  const res = await syncOps([
    { kind: "item.move", opId: "op-m-noid", payload: {} },
    { kind: "item.move", opId: "op-m-dir", payload: { id: "i-p1", direction: "sideways" } },
  ]);
  assert.equal(res.applied.length, 0);
  assert.equal(res.rejected.length, 2);
});

test("item.move is idempotent by opId", async () => {
  resetDb();
  await syncOps([
    { kind: "item.upsert", opId: "op-mi-i1", payload: { id: "i-p1", type: "todo", title: "First" } },
    { kind: "item.upsert", opId: "op-mi-i2", payload: { id: "i-p2", type: "todo", title: "Second" } },
  ]);
  const payload = {
    deviceId: "test-device",
    ops: [{ opId: "op-m-idem", kind: "item.move", payload: { id: "i-p2", direction: "up" } }],
  };
  const r1 = await app.inject({ method: "POST", url: "/api/sync", payload });
  assert.equal(r1.json().applied.length, 1);
  const r2 = await app.inject({ method: "POST", url: "/api/sync", payload });
  assert.equal(r2.json().applied.length, 1);

  // The swap happened exactly once: i-p1 moved past i-p2, not back again.
  const pri = await priorities(["i-p1", "i-p2"]);
  assert.equal(pri["i-p1"], 1);
  assert.equal(pri["i-p2"], 0);
});

test("colliding insert priorities are sanitized to the bottom slot", async () => {
  resetDb();
  // Two bucket items at 0 and 1 (insertion order).
  await syncOps([
    { kind: "item.upsert", opId: "op-c-i1", payload: { id: "i-c1", type: "todo", title: "First" } },
    { kind: "item.upsert", opId: "op-c-i2", payload: { id: "i-c2", type: "todo", title: "Second" } },
  ]);
  // Two offline devices each computed "bucket max + 1" = 2 and send it.
  await syncOps([
    { kind: "item.upsert", opId: "op-c-i3", payload: { id: "i-c3", type: "todo", title: "Third", priority: 2 } },
  ]);
  await syncOps([
    { kind: "item.upsert", opId: "op-c-i4", payload: { id: "i-c4", type: "todo", title: "Fourth", priority: 2 } },
  ]);

  const pri = await priorities(["i-c3", "i-c4"]);
  assert.equal(pri["i-c3"], 2, "the first device keeps the slot it saw");
  assert.equal(pri["i-c4"], 3, "the colliding priority moves to the bottom slot");

  // The sanitized item can still be moved — no equal-value no-op.
  await syncOps([{ kind: "item.move", opId: "op-c-up", payload: { id: "i-c4", direction: "up" } }]);
  const after = await priorities(["i-c3", "i-c4"]);
  assert.equal(after["i-c3"], 3);
  assert.equal(after["i-c4"], 2);
});

test("converting an event into the bucket sanitizes a colliding priority", async () => {
  resetDb();
  await syncOps([
    { kind: "item.upsert", opId: "op-x-i1", payload: { id: "i-x1", type: "todo", title: "First" } },
    // Scheduled event: outside the bucket, takes the bottom slot 1.
    {
      kind: "item.upsert",
      opId: "op-x-i2",
      payload: { id: "i-x2", type: "event", title: "Dentist", due_at: "2027-01-01T09:00:00Z" },
    },
    // Another bucket insert reuses the event's slot (bucket max is still 0).
    { kind: "item.upsert", opId: "op-x-i3", payload: { id: "i-x3", type: "todo", title: "Second" } },
  ]);
  const pri = await priorities(["i-x1", "i-x2", "i-x3"]);
  assert.equal(pri["i-x2"], 1, "scheduled event holds slot 1 outside the bucket");
  assert.equal(pri["i-x3"], 1, "bucket insert reused the slot");

  // Convert the event to a todo: its priority 1 now collides with i-x3.
  await syncOps([
    {
      kind: "item.upsert",
      opId: "op-x-conv",
      payload: { id: "i-x2", type: "todo", title: "Dentist", due_at: null },
    },
  ]);
  const after = await priorities(["i-x2", "i-x3"]);
  assert.equal(after["i-x2"], 2, "collision sanitized to the bottom slot");
  assert.equal(after["i-x3"], 1);
});

test("explicit priorities are kept when they do not collide", async () => {
  resetDb();
  await syncOps([
    { kind: "item.upsert", opId: "op-f-i1", payload: { id: "i-f1", type: "todo", title: "First" } },
    {
      kind: "item.upsert",
      opId: "op-f-i2",
      payload: { id: "i-f2", type: "todo", title: "Second", priority: 7 },
    },
  ]);
  const pri = await priorities(["i-f1", "i-f2"]);
  assert.equal(pri["i-f1"], 0);
  assert.equal(pri["i-f2"], 7, "gap preserved — no renumbering");
});

test("migration backfills priorities in title order on legacy DBs", async () => {
  const Database = (await import("better-sqlite3")).default;
  const legacyPath = path.join(tmp, "legacy.db");
  const legacy = new Database(legacyPath);
  // Old schema without the priority column (members kept so the FK resolves).
  legacy.exec(`
    CREATE TABLE members (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      color      TEXT NOT NULL,
      avatar     TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE items (
      id           TEXT PRIMARY KEY,
      type         TEXT NOT NULL CHECK (type IN ('todo', 'event')),
      title        TEXT NOT NULL,
      notes        TEXT NOT NULL DEFAULT '',
      person_id    TEXT REFERENCES members (id) ON DELETE SET NULL,
      due_at       TEXT,
      recurrence   TEXT,
      completed_at TEXT,
      deleted      INTEGER NOT NULL DEFAULT 0,
      updated_at   TEXT NOT NULL,
      created_at   TEXT NOT NULL
    );
  `);
  const insert = legacy.prepare(
    "INSERT INTO items (id, type, title, notes, updated_at, created_at) VALUES (?, ?, ?, '', ?, ?)",
  );
  const now = "2026-01-01T00:00:00.000Z";
  insert.run("l-c", "todo", "cherry", now, now);
  insert.run("l-a", "todo", "apple", now, now);
  insert.run("l-b", "event", "banana", now, now);
  legacy.close();

  // Boot the app against the legacy file in a child process — the parent's
  // db.ts singleton is already initialized on the new-schema DB.
  const srcUrl = new URL("../src/index.ts", import.meta.url).href;
  const script = `
    process.env.DB_PATH = ${JSON.stringify(legacyPath)};
    process.env.PHOTO_DIR = ${JSON.stringify(tmp)};
    process.env.STATIC_DIR = ${JSON.stringify(path.join(tmp, "no-static"))};
    const { buildServer } = await import(${JSON.stringify(srcUrl)});
    const app = await buildServer();
    await app.ready();
    const res = await app.inject("/api/state");
    console.log(JSON.stringify(res.json().items.map((i) => [i.title, i.priority])));
    await app.close();
  `;
  const out = execFileSync(process.execPath, ["--import", "tsx/esm", "--input-type=module", "-e", script], {
    encoding: "utf8",
  });
  const lines = out.trim().split("\n");
  const jsonLine = lines.find((line) => line.startsWith("[[")) ?? "";
  const rows = JSON.parse(jsonLine) as Array<[string, number]>;
  // Priorities preserve the previous alphabetical layout (title order). State
  // rows arrive in rowid order, so sort by title before comparing.
  assert.deepEqual(
    [...rows].sort(([a], [b]) => a.localeCompare(b)),
    [
      ["apple", 0],
      ["banana", 1],
      ["cherry", 2],
    ],
  );
});
