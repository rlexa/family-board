import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse } from "yaml";

// Hermetic: temp DB before the app module reads config. Dev mode => contract served.
const tmp = mkdtempSync(path.join(tmpdir(), "family-board-openapi-test-"));
process.env.DB_PATH = path.join(tmp, "test.db");
process.env.PHOTO_DIR = tmp;
process.env.STATIC_DIR = path.join(tmp, "no-static");
process.env.NODE_ENV = "development";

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

interface OpenApiDoc {
  paths: Record<string, Record<string, unknown>>;
}

/**
 * Parse the `printRoutes({ commonPrefix: false })` tree into method+path
 * pairs. Lines are indented in 4-char groups; the path is the concatenation
 * of the node keys along the chain, e.g. "/api/items" + "/:id".
 */
function parseRouteTree(tree: string): Array<{ method: string; path: string }> {
  const routes: Array<{ method: string; path: string }> = [];
  const stack: string[] = [];
  for (const line of tree.split("\n")) {
    if (!line.trim()) continue;
    let depth = 0;
    let rest = line;
    while (rest.startsWith("│   ") || rest.startsWith("    ")) {
      depth += 1;
      rest = rest.slice(4);
    }
    const glyph = rest.match(/^[├└]── /);
    if (!glyph) continue;
    rest = rest.slice(glyph[0].length);
    const withMethods = rest.match(/^(.*?) \(([^)]+)\)$/);
    const node = withMethods ? withMethods[1] : rest;
    stack.length = depth;
    stack.push(node);
    if (withMethods) {
      for (const method of withMethods[2].split(",")) {
        routes.push({ method: method.trim(), path: stack.join("") });
      }
    }
  }
  return routes;
}

/** Fastify params (:id) vs OpenAPI params ({id}). */
function toOpenApiPath(p: string): string {
  return p.replace(/:[A-Za-z]+/g, (m) => `{${m.slice(1)}}`);
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options", "trace"]);

test("yaml contract is served", async () => {
  const res = await app.inject("/api/openapi.yaml");
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-type"] ?? "", /^application\/yaml/);
  const doc = parse(res.body) as OpenApiDoc;
  assert.equal(doc.openapi, "3.1.0");
  assert.ok(doc.paths["/api/state"], "spec must document /api/state");
});

test("json contract mirrors the yaml", async () => {
  const res = await app.inject("/api/openapi.json");
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-type"] ?? "", /^application\/json/);
  const doc = JSON.parse(res.body) as OpenApiDoc;
  assert.equal(doc.openapi, "3.1.0");
  const yamlDoc = parse((await app.inject("/api/openapi.yaml")).body) as OpenApiDoc;
  assert.deepEqual(Object.keys(doc.paths).sort(), Object.keys(yamlDoc.paths).sort());
});

test("every operation has a unique operationId and the api tag", async () => {
  const doc = parse((await app.inject("/api/openapi.yaml")).body) as OpenApiDoc;
  const ids = new Set<string>();
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [key, value] of Object.entries(item)) {
      if (!HTTP_METHODS.has(key)) continue;
      const op = value as Record<string, unknown>;
      assert.ok(
        typeof op.operationId === "string" && op.operationId.length > 0,
        `missing operationId on ${key.toUpperCase()} ${path}`,
      );
      assert.ok(!ids.has(op.operationId as string), `duplicate operationId "${op.operationId}"`);
      ids.add(op.operationId as string);
      assert.deepEqual(op.tags, ["api"], `unexpected tags on ${key.toUpperCase()} ${path}`);
    }
  }
});

test("every registered route is covered by the spec (drift guard)", async () => {
  const doc = parse((await app.inject("/api/openapi.yaml")).body) as OpenApiDoc;
  const registered = parseRouteTree(app.printRoutes({ commonPrefix: false }));
  for (const { method, path: routePath } of registered) {
    // HEAD mirrors GET; "*" is the built-in 404 handler.
    if (method === "HEAD" || routePath === "*") continue;
    const openApiPath = toOpenApiPath(routePath);
    const entry = doc.paths[openApiPath];
    assert.ok(entry, `spec is missing path ${openApiPath}`);
    assert.ok(
      entry[method.toLowerCase()] !== undefined,
      `spec is missing ${method} ${openApiPath}`,
    );
  }
});

test("every spec path corresponds to a registered route (reverse drift guard)", async () => {
  const doc = parse((await app.inject("/api/openapi.yaml")).body) as OpenApiDoc;
  const registered = parseRouteTree(app.printRoutes({ commonPrefix: false }));
  const registeredKeys = new Set(
    registered.map(({ method, path: routePath }) => `${method} ${toOpenApiPath(routePath)}`),
  );
  for (const [openApiPath, item] of Object.entries(doc.paths)) {
    for (const [key, value] of Object.entries(item)) {
      if (!HTTP_METHODS.has(key)) continue; // path-level parameters/description etc.
      assert.ok(
        registeredKeys.has(`${key.toUpperCase()} ${openApiPath}`),
        `registered routes are missing ${key.toUpperCase()} ${openApiPath}`,
      );
      assert.notEqual(value, undefined);
    }
  }
});
