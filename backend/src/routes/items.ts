import type { FastifyInstance } from "fastify";
import {
  completeItem,
  deleteItem,
  deleteSubstep,
  db,
  patchItem,
  transaction,
  upsertItem,
  upsertSubstep,
} from "../db.js";
import { broadcastChanged } from "../sse.js";
import type { ItemDto } from "../types.js";

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

/** JSON field that may explicitly be null. */
function nullableStr(v: unknown): string | null | undefined {
  if (v === null) return null;
  return typeof v === "string" ? v : undefined;
}

export function registerItemRoutes(app: FastifyInstance): void {
  app.get("/api/items", () => ({
    items: db.prepare("SELECT * FROM items WHERE deleted = 0 ORDER BY due_at IS NULL, due_at").all() as ItemDto[],
  }));

  app.post("/api/items", (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const title = str(body.title);
    if (!title) return reply.code(400).send({ error: "title required" });
    const type = body.type === "event" ? "event" : "todo";
    const item = transaction(() =>
      upsertItem({
        type,
        title,
        notes: str(body.notes),
        person_id: body.person_id === null ? null : str(body.person_id),
        due_at: body.due_at === null ? null : str(body.due_at),
        recurrence: body.recurrence === null ? null : str(body.recurrence),
        tags: Array.isArray(body.tags) ? (body.tags as string[]) : undefined,
      }),
    );
    broadcastChanged({ source: "rest", route: "items.create" });
    return reply.code(201).send(item);
  });

  app.patch<{ Params: { id: string } }>("/api/items/:id", (req, reply) => {
    const item = transaction(() => patchItem(req.params.id, req.body as Record<string, unknown>));
    if (!item) return reply.code(404).send({ error: "not found" });
    broadcastChanged({ source: "rest", route: "items.patch" });
    return item;
  });

  app.delete<{ Params: { id: string } }>("/api/items/:id", (req, reply) => {
    const ok = transaction(() => deleteItem(req.params.id));
    if (!ok) return reply.code(404).send({ error: "not found" });
    broadcastChanged({ source: "rest", route: "items.delete" });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/api/items/:id/complete", (req, reply) => {
    const done = Boolean((req.body as Record<string, unknown>)?.done);
    const item = transaction(() => completeItem(req.params.id, done ? new Date().toISOString() : null));
    if (!item) return reply.code(404).send({ error: "not found" });
    broadcastChanged({ source: "rest", route: "items.complete" });
    return item;
  });

  app.get<{ Params: { id: string } }>("/api/items/:id/substeps", (req) => ({
    substeps: db
      .prepare("SELECT * FROM substeps WHERE item_id = ? ORDER BY position")
      .all(req.params.id),
  }));

  app.post<{ Params: { id: string } }>("/api/items/:id/substeps", (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const title = str(body.title);
    if (!title) return reply.code(400).send({ error: "title required" });
    const substep = transaction(() =>
      upsertSubstep({
        item_id: req.params.id,
        title,
        done: body.done === true || body.done === 1 ? 1 : 0,
        position: typeof body.position === "number" ? body.position : undefined,
      }),
    );
    broadcastChanged({ source: "rest", route: "substeps.create" });
    return reply.code(201).send(substep);
  });

  app.delete<{ Params: { id: string } }>("/api/substeps/:id", (req, reply) => {
    const ok = transaction(() => deleteSubstep(req.params.id));
    if (!ok) return reply.code(404).send({ error: "not found" });
    broadcastChanged({ source: "rest", route: "substeps.delete" });
    return { ok: true };
  });
}
