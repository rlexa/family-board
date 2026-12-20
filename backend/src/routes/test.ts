import type { FastifyInstance } from "fastify";
import {
  getStateVersion,
  setItemTags,
  transaction,
  upsertItem,
  upsertMember,
  upsertSubstep,
  upsertTag,
  wipeAll,
} from "../db.js";
import { broadcastChanged } from "../sse.js";
import type { SeedRequestDto } from "../types.js";

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function requireStr(v: unknown, field: string): string {
  const s = str(v);
  if (!s) throw new Error(`${field} is required`);
  return s;
}

function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object") throw new Error("expected an object entry");
  return v as Record<string, unknown>;
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/**
 * Materialize the cluster with the payload's fixed IDs. Runs inside the seed
 * transaction; any throw (missing id/name/title, FK violations for dangling
 * references) rolls the whole thing back.
 */
function materialize(body: SeedRequestDto): void {
  for (const member of list(body.members)) {
    const m = obj(member);
    upsertMember({
      id: requireStr(m.id, "members[].id"),
      name: requireStr(m.name, "members[].name"),
      color: str(m.color),
      avatar: m.avatar === null ? null : str(m.avatar) ?? null,
    });
  }

  for (const tag of list(body.tags)) {
    const t = obj(tag);
    upsertTag({
      id: requireStr(t.id, "tags[].id"),
      name: requireStr(t.name, "tags[].name"),
      color: str(t.color),
    });
  }

  // Item/tag links, unioned per item (SeedItemDto.tags first, itemTags after).
  const tagLinks = new Map<string, Set<string>>();
  const link = (itemId: string, tagId: string) => {
    const set = tagLinks.get(itemId) ?? new Set<string>();
    set.add(tagId);
    tagLinks.set(itemId, set);
  };

  for (const item of list(body.items)) {
    const it = obj(item);
    const id = requireStr(it.id, "items[].id");
    upsertItem({
      id,
      type: it.type === "event" ? "event" : "todo",
      title: requireStr(it.title, "items[].title"),
      notes: str(it.notes),
      person_id: it.person_id === null ? null : str(it.person_id),
      due_at: str(it.due_at) ?? null,
      recurrence: str(it.recurrence) ?? null,
      completed_at: str(it.completed_at) ?? null,
      priority: typeof it.priority === "number" ? it.priority : undefined,
    });
    for (const tagId of list(it.tags)) {
      link(id, requireStr(tagId, "items[].tags[]"));
    }
  }

  for (const entry of list(body.itemTags)) {
    const l = obj(entry);
    link(requireStr(l.item_id, "itemTags[].item_id"), requireStr(l.tag_id, "itemTags[].tag_id"));
  }

  for (const [itemId, tagIds] of tagLinks) {
    setItemTags(itemId, [...tagIds]);
  }

  for (const substep of list(body.substeps)) {
    const s = obj(substep);
    upsertSubstep({
      id: requireStr(s.id, "substeps[].id"),
      item_id: requireStr(s.item_id, "substeps[].item_id"),
      title: requireStr(s.title, "substeps[].title"),
      done: s.done === 1 ? 1 : 0,
      position: typeof s.position === "number" ? s.position : undefined,
    });
  }
}

export function registerTestRoutes(app: FastifyInstance): void {
  /**
   * Wipe-then-seed for e2e runs. One transaction: wipe all rows, materialize
   * the fixed-ID cluster, bump state_version once; broadcast "changed" once.
   * Registered only when TEST_SEED=1 (see config.testSeed) — never in images.
   */
  app.post<{ Body: SeedRequestDto }>("/test/seed", (req, reply) => {
    const body = req.body ?? {};
    try {
      transaction(() => {
        wipeAll();
        materialize(body);
      });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : String(err) });
    }
    broadcastChanged({ source: "seed" });
    return { ok: true, stateVersion: getStateVersion() };
  });
}