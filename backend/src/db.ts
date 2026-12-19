import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import type { ItemDto, ItemTagDto, MemberDto, SnapshotDto, SubstepDto, TagDto } from "./types.js";

export const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  avatar     TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  color      TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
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
CREATE INDEX IF NOT EXISTS idx_items_due ON items (due_at);
CREATE INDEX IF NOT EXISTS idx_items_person ON items (person_id);

CREATE TABLE IF NOT EXISTS substeps (
  id         TEXT PRIMARY KEY,
  item_id    TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  done       INTEGER NOT NULL DEFAULT 0,
  position   INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS item_tags (
  item_id TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  tag_id  TEXT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_id)
);

-- Idempotency log for sync ops.
CREATE TABLE IF NOT EXISTS applied_ops (
  op_id      TEXT PRIMARY KEY,
  device_id  TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
`);

/** Close the SQLite handle (used by tests before deleting temp DB files). */
export function closeDb(): void {
  db.close();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function getStateVersion(): number {
  const row = db
    .prepare("SELECT value FROM meta WHERE key = 'state_version'")
    .get() as { value: string } | undefined;
  return row ? Number(row.value) : 0;
}

export function bumpVersion(): number {
  db.prepare(
    "INSERT INTO meta (key, value) VALUES ('state_version', '0') ON CONFLICT (key) DO NOTHING",
  ).run();
  db.prepare("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'state_version'").run();
  return getStateVersion();
}

/** Run fn inside a transaction, then bump the state version once. */
export function transaction<T>(fn: () => T): T {
  const result = db.transaction(fn)();
  bumpVersion();
  return result;
}

export function snapshot(): SnapshotDto {
  return {
    serverTime: nowIso(),
    stateVersion: getStateVersion(),
    members: db.prepare("SELECT * FROM members ORDER BY name COLLATE NOCASE").all() as MemberDto[],
    tags: db.prepare("SELECT * FROM tags ORDER BY name COLLATE NOCASE").all() as TagDto[],
    items: db.prepare("SELECT * FROM items").all() as ItemDto[],
    substeps: db.prepare("SELECT * FROM substeps ORDER BY position").all() as SubstepDto[],
    itemTags: db.prepare("SELECT * FROM item_tags").all() as ItemTagDto[],
  };
}

// ---- idempotency ----

export function wasApplied(opId: string): boolean {
  const row = db.prepare("SELECT 1 FROM applied_ops WHERE op_id = ?").get(opId);
  return Boolean(row);
}

export function markApplied(opId: string, deviceId: string): void {
  db.prepare(
    "INSERT INTO applied_ops (op_id, device_id, applied_at) VALUES (?, ?, ?) ON CONFLICT (op_id) DO NOTHING",
  ).run(opId, deviceId, nowIso());
}

// ---- members ----

export function upsertMember(input: {
  id?: string;
  name: string;
  color?: string;
  avatar?: string | null;
}): MemberDto {
  const now = nowIso();
  const id = input.id ?? randomUUID();
  const existing = db.prepare("SELECT * FROM members WHERE id = ?").get(id) as MemberDto | undefined;
  if (existing) {
    db.prepare("UPDATE members SET name = ?, color = ?, avatar = ? WHERE id = ?").run(
      input.name ?? existing.name,
      input.color ?? existing.color,
      input.avatar === undefined ? existing.avatar : input.avatar,
      id,
    );
  } else {
    db.prepare(
      "INSERT INTO members (id, name, color, avatar, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(id, input.name, input.color ?? "#4b6cb7", input.avatar ?? null, now);
  }
  return db.prepare("SELECT * FROM members WHERE id = ?").get(id) as MemberDto;
}

/**
 * Test-only wipe: removes every data row (members, tags, items, substeps,
 * item_tags, applied_ops). Used by the gated seed endpoint — callers must
 * wrap this in transaction() so the state-version bump + SSE broadcast stay
 * consistent. Never called from product code paths.
 */
export function wipeAll(): void {
  db.prepare("DELETE FROM item_tags").run();
  db.prepare("DELETE FROM substeps").run();
  db.prepare("DELETE FROM items").run();
  db.prepare("DELETE FROM members").run();
  db.prepare("DELETE FROM tags").run();
  db.prepare("DELETE FROM applied_ops").run();
}

/**
 * True when another member already carries this name — case-insensitive, so
 * "alex" and "Alex" collide. `exceptId` exempts the member's own row, so
 * re-upserting a member with its own name stays legal.
 */
export function memberNameTaken(name: string, exceptId?: string): boolean {
  const row = db
    .prepare("SELECT 1 FROM members WHERE name COLLATE NOCASE = ? AND id <> ?")
    .get(name, exceptId ?? "");
  return Boolean(row);
}

/**
 * Hard delete: removes the member and every item owned by them. Owned items'
 * substeps and tag links cascade with the item rows. Unassigned items
 * (person_id IS NULL) and other members' data are untouched. Returns false
 * when the member does not exist (callers treat that as a no-op for sync).
 */
export function deleteMember(id: string): boolean {
  const existing = db.prepare("SELECT 1 FROM members WHERE id = ?").get(id);
  if (!existing) return false;
  db.prepare("DELETE FROM items WHERE person_id = ?").run(id);
  db.prepare("DELETE FROM members WHERE id = ?").run(id);
  return true;
}

// ---- tags ----

export function upsertTag(input: { id?: string; name: string; color?: string }): TagDto {
  const now = nowIso();
  const id = input.id ?? randomUUID();
  const existing = db.prepare("SELECT * FROM tags WHERE id = ?").get(id) as TagDto | undefined;
  if (existing) {
    db.prepare("UPDATE tags SET name = ?, color = ? WHERE id = ?").run(
      input.name ?? existing.name,
      input.color ?? existing.color,
      id,
    );
  } else {
    db.prepare("INSERT INTO tags (id, name, color, created_at) VALUES (?, ?, ?, ?)").run(
      id,
      input.name,
      input.color ?? "#2f855a",
      now,
    );
  }
  return db.prepare("SELECT * FROM tags WHERE id = ?").get(id) as TagDto;
}

// ---- items ----

export function getItem(id: string): ItemDto | undefined {
  return db.prepare("SELECT * FROM items WHERE id = ?").get(id) as ItemDto | undefined;
}

export function upsertItem(input: {
  id?: string;
  type?: "todo" | "event";
  title?: string;
  notes?: string;
  person_id?: string | null;
  due_at?: string | null;
  recurrence?: string | null;
  completed_at?: string | null;
  tags?: string[];
}): ItemDto {
  const now = nowIso();
  const id = input.id ?? randomUUID();
  const existing = getItem(id);
  if (existing) {
    db.prepare(
      `UPDATE items SET type = ?, title = ?, notes = ?, person_id = ?, due_at = ?,
       recurrence = ?, completed_at = ?, deleted = 0, updated_at = ? WHERE id = ?`,
    ).run(
      input.type ?? existing.type,
      input.title ?? existing.title,
      input.notes ?? existing.notes,
      input.person_id === undefined ? existing.person_id : input.person_id,
      input.due_at === undefined ? existing.due_at : input.due_at,
      input.recurrence === undefined ? existing.recurrence : input.recurrence,
      input.completed_at === undefined ? existing.completed_at : input.completed_at,
      now,
      id,
    );
  } else {
    db.prepare(
      `INSERT INTO items (id, type, title, notes, person_id, due_at, recurrence,
       completed_at, deleted, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    ).run(
      id,
      input.type ?? "todo",
      input.title ?? "Untitled",
      input.notes ?? "",
      input.person_id ?? null,
      input.due_at ?? null,
      input.recurrence ?? null,
      input.completed_at ?? null,
      now,
      now,
    );
  }
  if (input.tags !== undefined) {
    setItemTags(id, input.tags);
  }
  return getItem(id)!;
}

export function patchItem(id: string, patch: Record<string, unknown>): ItemDto | null {
  const existing = getItem(id);
  if (!existing) return null;
  return upsertItem({
    id,
    type: patch.type as "todo" | "event" | undefined,
    title: patch.title as string | undefined,
    notes: patch.notes as string | undefined,
    person_id: patch.person_id as string | null | undefined,
    due_at: patch.due_at as string | null | undefined,
    recurrence: patch.recurrence as string | null | undefined,
    completed_at: patch.completed_at as string | null | undefined,
  });
}

/** Tombstone: keeps the row so other clients learn about the deletion. */
export function deleteItem(id: string): boolean {
  const existing = getItem(id);
  if (!existing) return false;
  db.prepare("UPDATE items SET deleted = 1, updated_at = ? WHERE id = ?").run(nowIso(), id);
  return true;
}

export function completeItem(id: string, completedAt: string | null): ItemDto | null {
  const existing = getItem(id);
  if (!existing) return null;
  db.prepare("UPDATE items SET completed_at = ?, updated_at = ? WHERE id = ?").run(
    completedAt,
    nowIso(),
    id,
  );
  return getItem(id)!;
}

export function setItemTags(itemId: string, tagIds: string[]): void {
  db.prepare("DELETE FROM item_tags WHERE item_id = ?").run(itemId);
  const insert = db.prepare("INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (?, ?)");
  for (const tagId of tagIds) {
    insert.run(itemId, tagId);
  }
}

// ---- substeps ----

export function upsertSubstep(input: {
  id?: string;
  item_id: string;
  title?: string;
  done?: 0 | 1;
  position?: number;
}): SubstepDto {
  const now = nowIso();
  const id = input.id ?? randomUUID();
  const existing = db.prepare("SELECT * FROM substeps WHERE id = ?").get(id) as
    | SubstepDto
    | undefined;
  if (existing) {
    db.prepare("UPDATE substeps SET title = ?, done = ?, position = ?, updated_at = ? WHERE id = ?")
      .run(
        input.title ?? existing.title,
        input.done === undefined ? existing.done : input.done,
        input.position ?? existing.position,
        now,
        id,
      );
  } else {
    db.prepare(
      "INSERT INTO substeps (id, item_id, title, done, position, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(
      id,
      input.item_id,
      input.title ?? "",
      input.done ?? 0,
      input.position ?? 0,
      now,
    );
  }
  return db.prepare("SELECT * FROM substeps WHERE id = ?").get(id) as SubstepDto;
}

export function deleteSubstep(id: string): boolean {
  const info = db.prepare("DELETE FROM substeps WHERE id = ?").run(id);
  return info.changes > 0;
}
