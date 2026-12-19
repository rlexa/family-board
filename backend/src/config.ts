export const config = {
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? "0.0.0.0",
  dbPath: process.env.DB_PATH ?? "./data/family-board.db",
  photoDir: process.env.PHOTO_DIR ?? "",
  staticDir: process.env.STATIC_DIR ?? "../frontend/dist/browser",
  photoScanIntervalMs: Number(process.env.PHOTO_SCAN_INTERVAL_MS ?? 5 * 60_000),
  /** Production images set NODE_ENV=production; the OpenAPI contract is dev-only. */
  isProduction: process.env.NODE_ENV === "production",
  /** Opt-in test-seed surface (POST /test/seed); never set in compose/Dockerfile. */
  testSeed: process.env.TEST_SEED === "1",
};
