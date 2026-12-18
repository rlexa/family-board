import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

export interface PhotoMetaDto {
  name: string;
  mtime: string;
  size: number;
}

let cache: PhotoMetaDto[] = [];
let lastScan = 0;

export function scanPhotos(): PhotoMetaDto[] {
  const dir = config.photoDir;
  if (!dir || !existsSync(dir)) {
    cache = [];
    lastScan = Date.now();
    return cache;
  }
  const photos: PhotoMetaDto[] = [];
  for (const entry of readdirSync(dir)) {
    const ext = path.extname(entry).toLowerCase();
    if (!IMAGE_EXT.has(ext)) continue;
    const full = path.join(dir, entry);
    try {
      const st = statSync(full);
      if (!st.isFile()) continue;
      photos.push({ name: entry, mtime: st.mtime.toISOString(), size: st.size });
    } catch {
      // file disappeared mid-scan; skip
    }
  }
  photos.sort((a, b) => b.mtime.localeCompare(a.mtime));
  cache = photos.slice(0, 500);
  lastScan = Date.now();
  return cache;
}

export function startPhotoScanner(): NodeJS.Timeout {
  scanPhotos();
  return setInterval(scanPhotos, config.photoScanIntervalMs).unref();
}

/** Reject anything that is not a plain filename inside PHOTO_DIR. */
function safeName(name: string): string | null {
  const base = path.basename(name);
  if (base !== name || base === "." || base === ".." || base.includes("..")) return null;
  if (!IMAGE_EXT.has(path.extname(base).toLowerCase())) return null;
  return base;
}

export function registerPhotoRoutes(app: FastifyInstance): void {
  app.get("/api/photos", () => ({
    scannedAt: new Date(lastScan).toISOString(),
    photos: cache,
  }));

  app.get<{ Params: { file: string } }>("/api/photos/:file", (req, reply) => {
    const name = safeName(req.params.file);
    if (!name) return reply.code(400).send({ error: "invalid file name" });
    const full = path.join(config.photoDir, name);
    if (!existsSync(full)) return reply.code(404).send({ error: "not found" });
    const st = statSync(full);
    const etag = `"${st.mtimeMs}-${st.size}"`;
    if (req.headers["if-none-match"] === etag) return reply.code(304).send();
    const ext = path.extname(name).toLowerCase();
    const mime =
      ext === ".png" ? "image/png" : ext === ".gif" ? "image/gif" : ext === ".webp" ? "image/webp" : "image/jpeg";
    reply.header("ETag", etag).header("Cache-Control", "public, max-age=3600").type(mime);
    return reply.send(createReadStream(full));
  });
}
