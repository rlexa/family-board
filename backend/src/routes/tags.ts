import type { FastifyInstance } from "fastify";
import { db, transaction, upsertTag } from "../db.js";
import { broadcastChanged } from "../sse.js";
import type { TagDto } from "../types.js";

export function registerTagRoutes(app: FastifyInstance): void {
  app.get("/api/tags", () => ({
    tags: db.prepare("SELECT * FROM tags ORDER BY name COLLATE NOCASE").all() as TagDto[],
  }));

  app.post("/api/tags", (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    if (!name) return reply.code(400).send({ error: "name required" });
    const tag = transaction(() =>
      upsertTag({
        name,
        color: typeof body.color === "string" ? body.color : undefined,
      }),
    );
    broadcastChanged({ source: "rest", route: "tags.create" });
    return reply.code(201).send(tag);
  });

  app.patch<{ Params: { id: string } }>("/api/tags/:id", (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const existing = db.prepare("SELECT * FROM tags WHERE id = ?").get(req.params.id) as
      | TagDto
      | undefined;
    if (!existing) return reply.code(404).send({ error: "not found" });
    const tag = transaction(() =>
      upsertTag({
        id: existing.id,
        name: typeof body.name === "string" ? body.name : existing.name,
        color: typeof body.color === "string" ? body.color : existing.color,
      }),
    );
    broadcastChanged({ source: "rest", route: "tags.patch" });
    return tag;
  });

  app.delete<{ Params: { id: string } }>("/api/tags/:id", (req, reply) => {
    const info = transaction(() => db.prepare("DELETE FROM tags WHERE id = ?").run(req.params.id));
    if (info.changes === 0) return reply.code(404).send({ error: "not found" });
    broadcastChanged({ source: "rest", route: "tags.delete" });
    return { ok: true };
  });
}
