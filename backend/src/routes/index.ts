import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { registerEventRoutes } from "./events.js";
import { registerItemRoutes } from "./items.js";
import { registerMemberRoutes } from "./members.js";
import { registerOpenApiRoutes } from "./openapi.js";
import { registerPhotoRoutes } from "./photos.js";
import { registerStateRoutes } from "./state.js";
import { registerSyncRoutes } from "./sync.js";
import { registerTagRoutes } from "./tags.js";
import { registerTestRoutes } from "./test.js";

export function registerRoutes(app: FastifyInstance): void {
  registerStateRoutes(app);
  registerSyncRoutes(app);
  registerItemRoutes(app);
  registerMemberRoutes(app);
  registerTagRoutes(app);
  registerPhotoRoutes(app);
  registerEventRoutes(app);
  // Contract endpoints are dev-only; prod builds set NODE_ENV=production.
  if (!config.isProduction) {
    registerOpenApiRoutes(app);
  }
  // Seed surface is opt-in (TEST_SEED=1); images never set it, so it never ships.
  if (config.testSeed) {
    registerTestRoutes(app);
  }
}
