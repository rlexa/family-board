import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Hermetic: temp DB before the app module reads config. Prod mode => contract hidden.
const tmp = mkdtempSync(path.join(tmpdir(), "family-board-openapi-prod-test-"));
process.env.DB_PATH = path.join(tmp, "test.db");
process.env.PHOTO_DIR = tmp;
process.env.STATIC_DIR = path.join(tmp, "no-static");
process.env.NODE_ENV = "production";

const { buildServer } = await import("../src/index.js");
const { closeDb } = await import("../src/db.js");
const app = await buildServer();
await app.ready();

after(async () => {
  await app.close();
  closeDb();
  try {
    rmSync(tmp, { recursive: true, force: true });
  } catch {
    // Best effort: leftover temp files are harmless.
  }
});

test("contract endpoints are not registered in production", async () => {
  for (const url of ["/api/openapi.yaml", "/api/openapi.json"]) {
    const res = await app.inject(url);
    assert.equal(res.statusCode, 404, `${url} must 404 in production`);
  }
  // The API itself still works.
  const health = await app.inject("/api/health");
  assert.equal(health.statusCode, 200);
});
