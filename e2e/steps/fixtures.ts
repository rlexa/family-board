import { createBdd, defineParameterType, test as base } from 'playwright-bdd';
import type { Page } from '@playwright/test';
import type { components } from '../generated/test-schema.js';
import { AppPage } from './pages/app.page.js';
import { BoardPage } from './pages/board.page.js';
import { EditItemPage } from './pages/edit-item.page.js';
import { MembersPage } from './pages/members.page.js';
import { SettingsPage } from './pages/settings.page.js';
import { FROZEN_DAY } from './reference.js';

type SeedRequestDto = components['schemas']['SeedRequestDto'];
type SeedResponseDto = components['schemas']['SeedResponseDto'];

type Fixtures = {
  appPage: AppPage;
  boardPage: BoardPage;
  editItemPage: EditItemPage;
  membersPage: MembersPage;
  settingsPage: SettingsPage;
  /** Second browser window on its own context — an independent op queue. */
  secondPage: Page;
  /**
   * Wipes the database eagerly at setup, then seeds the supplied cluster and
   * leaves the app running on it, so following steps can interact immediately.
   * Returns the seed response (`{ok, stateVersion}`).
   */
  seed: (doc?: SeedRequestDto) => Promise<SeedResponseDto>;
  /** Accepts the next `window.prompt` with the given answer (tag creation). */
  armPrompt: (answer: string) => void;
};

export const test = base.extend<Fixtures>({
  /**
   * Playwright's built-in `page` fixture creates the page from `context`;
   * overriding via `context` keeps the config's baseURL/timezoneId in effect
   * and installs the frozen clock before any navigation.
   */
  page: async ({ context }, use) => {
    const page = await context.newPage();
    await page.clock.install({ time: FROZEN_DAY });
    await use(page);
  },

  seed: async ({ page }, use) => {
    // Eager wipe: every scenario starts from an empty database.
    await page.request.post('/test/seed', { data: {} });
    await use(async (doc: SeedRequestDto = {}) => {
      const res = await page.request.post('/test/seed', { data: doc });
      if (!res.ok()) {
        throw new Error(`Seed failed (${res.status()}): ${await res.text()}`);
      }
      // Load the app on the seeded cluster. Scenarios that open explicitly
      // (board/app/members) simply re-navigate — harmless and idempotent.
      await page.goto('/');
      await page.getByTestId('clock').waitFor();
      return (await res.json()) as SeedResponseDto;
    });
  },

  armPrompt: async ({ page }, use) => {
    await use((answer: string) => {
      void page.once('dialog', (dialog) => {
        void dialog.accept(answer);
      });
    });
  },

  appPage: async ({ page }, use) => {
    await use(new AppPage(page));
  },
  boardPage: async ({ page }, use) => {
    await use(new BoardPage(page));
  },
  editItemPage: async ({ page }, use) => {
    await use(new EditItemPage(page));
  },
  membersPage: async ({ page }, use) => {
    await use(new MembersPage(page));
  },
  settingsPage: async ({ page }, use) => {
    await use(new SettingsPage(page));
  },
  /**
   * A second browser context simulating a second device: separate contexts
   * keep separate storage, so each window has its own IndexedDB op queue.
   * baseURL/timezone mirror playwright.config.ts; the frozen clock matches
   * the primary page fixture.
   */
  secondPage: async ({ browser }, use) => {
    const context = await browser.newContext({
      baseURL: 'http://127.0.0.1:8901',
      timezoneId: 'Europe/Berlin',
    });
    const page = await context.newPage();
    await page.clock.install({ time: FROZEN_DAY });
    await use(page);
    await context.close();
  },
});

/**
 * BDD expressions enabled: `{name}` placeholders in step patterns are inferred
 * (string/number/DataTable) and match Gherkin captures positionally.
 */
export const { Given, When, Then, Step } = createBdd(test, { bddExpr: true });

/**
 * Parameter types for the named captures used across the step definitions.
 * All match any run of non-quote characters — the surrounding quotes live in
 * the step patterns themselves.
 */
const QUOTED = /[^"]+/;
for (const name of [
  'column',
  'datetime',
  'label',
  'name',
  'reason',
  'text',
  'time',
  'title',
  'titles',
  'type',
  'value',
]) {
  defineParameterType({ name, regexp: QUOTED, transformer: (value: string) => value });
}