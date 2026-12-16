import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { parse } from "yaml";

// Resolved relative to this module, so it works under tsx (src/routes/) and
// the built output (dist/routes/) alike — same directory depth in both.
const specPath = fileURLToPath(new URL("../../openapi.yaml", import.meta.url));

/**
 * Serves the hand-authored OpenAPI contract. Registered only on non-prod
 * starts (see routes/index.ts); production images set NODE_ENV=production,
 * so the endpoints are never registered and simply 404.
 */
export function registerOpenApiRoutes(app: FastifyInstance): void {
  const yamlText = readFileSync(specPath, "utf8");
  const jsonText = JSON.stringify(parse(yamlText));

  app.get("/api/openapi.yaml", (_req, reply) => {
    reply.type("application/yaml");
    return reply.send(yamlText);
  });

  app.get("/api/openapi.json", (_req, reply) => {
    reply.type("application/json");
    return reply.send(jsonText);
  });
}
