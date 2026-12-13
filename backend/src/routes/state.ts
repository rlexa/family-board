import type { FastifyInstance } from "fastify";
import { getStateVersion, snapshot } from "../db.js";

export function registerStateRoutes(app: FastifyInstance): void {
  /**
   * Full snapshot. Conditional via ETag (state version), so unchanged
   * fetches cost a 304 — this is what keeps the NAS load low.
   */
  app.get("/api/state", (req, reply) => {
    const etag = `"${getStateVersion()}"`;
    if (req.headers["if-none-match"] === etag) {
      return reply.code(304).send();
    }
    reply.header("ETag", etag).header("Cache-Control", "no-store");
    return snapshot();
  });

  app.get("/api/health", () => ({ ok: true, stateVersion: getStateVersion() }));
}
