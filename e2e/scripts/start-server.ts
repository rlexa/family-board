import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

/**
 * E2E server launcher (webServer command in playwright.config.ts).
 *
 * Runs the backend in production shape — serving the built frontend from
 * STATIC_DIR on one port — with a fresh temp DB and a temp PHOTO_DIR seeded
 * with placeholder JPEGs. Test-seed surface is enabled via TEST_SEED=1.
 */

const e2eDir = path.dirname(fileURLToPath(new URL('.', import.meta.url)));
const repoRoot = path.resolve(e2eDir, '..');
const frontendIndex = path.join(repoRoot, 'frontend', 'dist', 'browser', 'index.html');

// Fail-fast guard: without the built frontend the app shell would 404 and
// Playwright would hang on the webServer wait instead of failing clearly.
if (!existsSync(frontendIndex)) {
  console.error(
    '[e2e] frontend/dist/browser/index.html is missing.\n' +
      '       Run `npm run build` in frontend/ first.',
  );
  process.exit(1);
}

const port = 8901;
const host = '127.0.0.1';
const runId = `${process.pid}-${Date.now()}`;
const dbPath = path.join(tmpdir(), `family-board-e2e-${runId}.db`);
const photoDir = path.join(tmpdir(), `family-board-e2e-photos-${runId}`);

/** Minimal valid JPEG (1x1). Identical bytes; order is driven by mtime. */
const PLACEHOLDER_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a' +
    'HBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA' +
    '/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/' +
    '2gAIAQEAAD8AVN//2Q==',
  'base64',
);

function cleanup(): void {
  for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    try {
      rmSync(file, { force: true });
    } catch {
      // best-effort teardown
    }
  }
  try {
    rmSync(photoDir, { recursive: true, force: true });
  } catch {
    // best-effort teardown
  }
}

process.on('exit', cleanup);
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));

// Seed the photo dir before the backend starts — the scanner only rescans
// every PHOTO_SCAN_INTERVAL_MS, so files must exist at boot to be seen.
mkdirSync(photoDir, { recursive: true });
const now = Date.now();
const photoNames = ['photo-a.jpg', 'photo-b.jpg', 'photo-c.jpg'];
photoNames.forEach((name, i) => {
  const full = path.join(photoDir, name);
  writeFileSync(full, PLACEHOLDER_JPEG);
  // Deterministic mtimes: photo-a newest … photo-c oldest (scanner sorts
  // mtime descending) → slideshow order is photo-a, photo-b, photo-c.
  const mtime = new Date(now + (photoNames.length - i) * 1000);
  utimesSync(full, mtime, mtime);
});

const tsxCli = path.join(e2eDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const backendEntry = path.join(repoRoot, 'backend', 'src', 'index.ts');

const child = spawn(process.execPath, [tsxCli, backendEntry], {
  cwd: e2eDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: String(port),
    HOST: host,
    DB_PATH: dbPath,
    PHOTO_DIR: photoDir,
    STATIC_DIR: path.join(repoRoot, 'frontend', 'dist', 'browser'),
    TEST_SEED: '1',
  },
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});