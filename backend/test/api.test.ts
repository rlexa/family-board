import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Hermetic: temp DB before the app module reads config.
const tmp = mkdtempSync(path.join(tmpdir(), "family-board-test-"));
process.env.DB_PATH = path.join(tmp, "test.db");
process.env.PHOTO_DIR = tmp;
process.env.STATIC_DIR = path.join(tmp, "no-static");

const { buildServer } = await import("../src/index.js");
const { closeDb } = await import("../src/db.js");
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
