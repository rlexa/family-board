import type { FastifyInstance } from "fastify";
import { getStateVersion } from "../db.js";
import { onChanged } from "../sse.js";

const HEARTBEAT_MS = 30_000;

export function registerEventRoutes(app: FastifyInstance): void {
  /**
   * Server-Sent Events stream. Clients hold one connection and refetch
   * /api/state only when a "changed" event arrives — no polling.
   */
  app.get("/api/events", (req, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    reply.raw.write(`event: hello\ndata: ${JSON.stringify({ stateVersion: getStateVersion() })}\n\n`);

    const send = (event: string, data: unknown): void => {
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const off = onChanged((detail) => send("changed", detail));
    const heartbeat = setInterval(() => send("ping", { t: Date.now() }), HEARTBEAT_MS);

    req.raw.on("close", () => {
      clearInterval(heartbeat);
      off();
    });
  });
}
