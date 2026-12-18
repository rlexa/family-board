import type { FastifyInstance } from "fastify";
import { db, deleteMember, memberNameTaken, transaction, upsertMember } from "../db.js";
import { broadcastChanged } from "../sse.js";
import type { MemberDto } from "../types.js";

export function registerMemberRoutes(app: FastifyInstance): void {
  app.get("/api/members", () => ({
    members: db.prepare("SELECT * FROM members ORDER BY name COLLATE NOCASE").all() as MemberDto[],
  }));

  app.post("/api/members", (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    if (!name) return reply.code(400).send({ error: "name required" });
    if (memberNameTaken(name)) return reply.code(409).send({ error: "name already taken" });
    const member = transaction(() =>
      upsertMember({
        name,
        color: typeof body.color === "string" ? body.color : undefined,
        avatar: typeof body.avatar === "string" ? body.avatar : null,
      }),
    );
    broadcastChanged({ source: "rest", route: "members.create" });
    return reply.code(201).send(member);
  });

  app.patch<{ Params: { id: string } }>("/api/members/:id", (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const existing = db.prepare("SELECT * FROM members WHERE id = ?").get(req.params.id) as
      | MemberDto
      | undefined;
    if (!existing) return reply.code(404).send({ error: "not found" });
    const name = typeof body.name === "string" ? body.name : existing.name;
    if (memberNameTaken(name, existing.id)) return reply.code(409).send({ error: "name already taken" });
    const member = transaction(() =>
      upsertMember({
        id: existing.id,
        name,
        color: typeof body.color === "string" ? body.color : existing.color,
        avatar: body.avatar === null ? null : typeof body.avatar === "string" ? body.avatar : existing.avatar,
      }),
    );
    broadcastChanged({ source: "rest", route: "members.patch" });
    return member;
  });

  app.delete<{ Params: { id: string } }>("/api/members/:id", (req, reply) => {
    const deleted = transaction(() => deleteMember(req.params.id));
    if (!deleted) return reply.code(404).send({ error: "not found" });
    broadcastChanged({ source: "rest", route: "members.delete" });
    return { ok: true };
  });
}
