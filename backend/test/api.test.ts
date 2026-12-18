import { test, after } from "node:test";
import assert from "node:assert/strict";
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
