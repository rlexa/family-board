import type { FastifyInstance } from "fastify";
import {
  completeItem,
  deleteItem,
  deleteMember,
  deleteSubstep,
  markApplied,
  memberNameTaken,
  moveItem,
  nowIso,
  getStateVersion,
  patchItem,
  setItemTags,
  transaction,
  upsertItem,
  upsertMember,
  upsertSubstep,
  upsertTag,
  wasApplied,
} from "../db.js";
import { broadcastChanged } from "../sse.js";
import type { SyncOpDto } from "../types.js";

interface SyncBody {
  deviceId?: string;
  ops?: SyncOpDto[];
}

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function applyOp(op: SyncOpDto): void {
  const p = op.payload ?? {};
  switch (op.kind) {
    case "member.upsert": {
      const name = str(p.name);
      if (!name) throw new Error("member.upsert requires payload.name");
      const id = str(p.id);
      if (memberNameTaken(name, id)) throw new Error("member.upsert: name already taken");
      upsertMember({
        id,
        name,
        color: str(p.color),
        avatar: p.avatar === null ? null : str(p.avatar) ?? undefined,
      });
      break;
    }
    case "member.delete": {
      const id = str(p.id);
      if (!id) throw new Error("member.delete requires payload.id");
      // Idempotent: an unknown id is a no-op, still marked applied.
      deleteMember(id);
      break;
    }
    case "tag.upsert": {
      const name = str(p.name);
      if (!name) throw new Error("tag.upsert requires payload.name");
      upsertTag({ id: str(p.id), name, color: str(p.color) });
      break;
    }
    case "item.upsert": {
      const title = str(p.title);
      if (!title) throw new Error("item.upsert requires payload.title");
      const type = p.type === "event" ? "event" : "todo";
      upsertItem({
        id: str(p.id),
        type,
        title,
        notes: str(p.notes),
        person_id: p.person_id === null ? null : str(p.person_id),
        due_at: p.due_at === null ? null : str(p.due_at),
        recurrence: p.recurrence === null ? null : str(p.recurrence),
        completed_at: p.completed_at === null ? null : str(p.completed_at),
        priority: typeof p.priority === "number" ? p.priority : undefined,
        tags: Array.isArray(p.tags) ? (p.tags as string[]) : undefined,
      });
      break;
    }
    case "item.patch": {
      const id = str(p.id);
      if (!id) throw new Error("item.patch requires payload.id");
      if (!patchItem(id, p)) throw new Error(`item.patch: unknown id ${id}`);
      break;
    }
    case "item.delete": {
      const id = str(p.id);
      if (!id) throw new Error("item.delete requires payload.id");
      deleteItem(id);
      break;
    }
    case "item.complete": {
      const id = str(p.id);
      if (!id) throw new Error("item.complete requires payload.id");
      completeItem(id, p.completedAt === null || p.completedAt === undefined ? null : str(p.completedAt) ?? null);
      break;
    }
    case "item.move": {
      const id = str(p.id);
      if (!id) throw new Error("item.move requires payload.id");
      if (p.direction !== "up" && p.direction !== "down") {
        throw new Error('item.move requires payload.direction "up" or "down"');
      }
      // Idempotent-friendly: unknown, tombstoned, non-bucket or edge ids are
      // applied no-ops, still marked applied (consistent with member.delete).
      moveItem(id, p.direction);
      break;
    }
    case "item.tags": {
      const itemId = str(p.itemId);
      if (!itemId) throw new Error("item.tags requires payload.itemId");
      setItemTags(itemId, Array.isArray(p.tagIds) ? (p.tagIds as string[]) : []);
      break;
    }
    case "substep.upsert": {
      const itemId = str(p.itemId);
      const title = str(p.title);
      if (!itemId || !title) throw new Error("substep.upsert requires payload.itemId and payload.title");
      upsertSubstep({
        id: str(p.id),
        item_id: itemId,
        title,
        done: p.done === 1 || p.done === true ? 1 : 0,
        position: typeof p.position === "number" ? p.position : undefined,
      });
      break;
    }
    case "substep.delete": {
      const id = str(p.id);
      if (!id) throw new Error("substep.delete requires payload.id");
      deleteSubstep(id);
      break;
    }
    default:
      throw new Error(`unknown op kind: ${String(op.kind)}`);
  }
}

export function registerSyncRoutes(app: FastifyInstance): void {
  /**
   * Batch of queued client ops. Idempotent by opId; ops are applied in
   * receipt order inside one transaction. Conflicts are effectively
   * last-sync-wins (see docs/SYNC.md).
   */
  app.post<{ Body: SyncBody }>("/api/sync", (req, reply) => {
    const body = req.body ?? {};
    const deviceId = str(body.deviceId) ?? "unknown";
    const ops = Array.isArray(body.ops) ? body.ops : [];

    const applied: string[] = [];
    const rejected: Array<{ opId: string; reason: string }> = [];
    // Dedupe opIds within this batch as well as against the applied log.
    const seen = new Set<string>();

    transaction(() => {
      for (const op of ops) {
        if (!op || typeof op.opId !== "string" || !op.opId) {
          rejected.push({ opId: String(op?.opId ?? "?"), reason: "missing opId" });
          continue;
        }
        if (seen.has(op.opId)) continue; // duplicate within this batch
        seen.add(op.opId);
        if (wasApplied(op.opId)) {
          applied.push(op.opId);
          continue;
        }
        try {
          applyOp(op);
          markApplied(op.opId, deviceId);
          applied.push(op.opId);
        } catch (err) {
          rejected.push({ opId: op.opId, reason: err instanceof Error ? err.message : String(err) });
        }
      }
    });

    broadcastChanged({ source: "sync", deviceId, applied: applied.length, rejected: rejected.length });
    return { serverTime: nowIso(), stateVersion: getStateVersion(), applied, rejected };
  });
}
