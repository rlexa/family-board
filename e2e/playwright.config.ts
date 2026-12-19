import { defineBddConfig } from 'playwright-bdd';
import { defineConfig } from '@playwright/test';

/**
 * bddgen compiles `features/*.feature` into `generated/*.spec.js` (plain JS);
 * generated specs import the extended `test` from `steps/fixtures.ts`.
 * `outputDir` is set explicitly so generated specs land under the gitignored
 * `e2e/generated/` (bddgen's default is `.features-gen`).
 */
const testDir = defineBddConfig({
  features: 'features',
  steps: 'steps',
  outputDir: 'generated',
});

export default defineConfig({
  testDir,
  workers: 1,
  fullyParallel: false,
  // Playwright 1.66 config key is `reporter` (singular), not `reporters`.
  reporter: [
    ['list'],
    // Overview report for `npm run report` (playwright show-report).
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        baseURL: 'http://127.0.0.1:8901',
        // Frozen clock reference is a Berlin wall-clock time.
        timezoneId: 'Europe/Berlin',
      },
    },
  ],
  webServer: {
    // Fail-fast guard lives inside the script: it exits with a clear message
    // when frontend/dist/browser/index.html is missing, instead of hanging.
    command: 'tsx scripts/start-server.ts',
    url: 'http://127.0.0.1:8901/',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});