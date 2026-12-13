import type { FastifyInstance } from "fastify";
import { registerEventRoutes } from "./events.js";
import { registerItemRoutes } from "./items.js";
import { registerMemberRoutes } from "./members.js";
import { registerPhotoRoutes } from "./photos.js";
import { registerStateRoutes } from "./state.js";
import { registerSyncRoutes } from "./sync.js";
import { registerTagRoutes } from "./tags.js";

export function registerRoutes(app: FastifyInstance): void {
  registerStateRoutes(app);
  registerSyncRoutes(app);
  registerItemRoutes(app);
  registerMemberRoutes(app);
  registerTagRoutes(app);
  registerPhotoRoutes(app);
  registerEventRoutes(app);
}
