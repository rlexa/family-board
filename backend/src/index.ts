import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { config } from "./config.js";
import { registerRoutes } from "./routes/index.js";
import { startPhotoScanner } from "./routes/photos.js";

export async function buildServer() {
  const app = Fastify({ logger: true });
  registerRoutes(app);

  if (existsSync(config.staticDir)) {
    await app.register(fastifyStatic, {
      root: path.resolve(config.staticDir),
      index: ["index.html"],
    });
    // SPA fallback: anything not under /api/ serves the app shell.
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "not found" });
      }
      return reply.sendFile("index.html");
    });
  }

  return app;
}

async function main(): Promise<void> {
  const app = await buildServer();
  startPhotoScanner();
  await app.listen({ port: config.port, host: config.host });
}

// Only auto-start when this file is the entry point (not when imported by tests).
const isEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntry) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
