import { expect } from '@playwright/test';
import { Then, When } from './fixtures.js';
import { findItem } from './api.js';
import { readQueue } from './queue.js';
import { AppPage } from './pages/app.page.js';
import { BoardPage } from './pages/board.page.js';
import { EditItemPage } from './pages/edit-item.page.js';

const SYNC_PATTERN = '**/api/sync';
const SAVE_FAILED = 'Einige Änderungen konnten nicht gespeichert werden';

/** Captured drained request body (`{deviceId, ops}`) for the dedupe replay. */
let capturedBody: { deviceId: string; ops: Array<{ opId: string }> } | null = null;

When('I go offline', async ({ context }) => {
  await context.setOffline(true);
});

When('I go back online', async ({ context }) => {
  await context.setOffline(false);
});

When('I block the sync endpoint', async ({ context }) => {
  await context.route(SYNC_PATTERN, (route) => route.abort());
});

When('I lift the sync block', async ({ context }) => {
  await context.unroute(SYNC_PATTERN);
});

/** Server answers 200 but rejects every op with the given reason. */
When('I make the server reject every op with reason "{reason}"', async ({ context }, reason) => {
  await context.route(SYNC_PATTERN, (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { ops?: Array<{ opId: string }> };
    void route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        applied: [],
        rejected: (body.ops ?? []).map((op) => ({ opId: op.opId, reason })),
      }),
    });
  });
});

/** Intercepts drained sync requests: records the body, lets it through. */
When('I record the drained sync request', async ({ context }) => {
  capturedBody = null;
  await context.route(SYNC_PATTERN, async (route) => {
    const body = JSON.parse(route.request().postData() ?? 'null');
    if (body && Array.isArray(body.ops)) {
      capturedBody = { deviceId: body.deviceId, ops: body.ops };
    }
    await route.continue();
  });
});

Then('the queue holds {int} op\\(s\\)', async ({ page }, count) => {
  await expect.poll(async () => (await readQueue(page)).length, { timeout: 10_000 }).toBe(count);
});

Then('the queue is empty', async ({ page }) => {
  await expect.poll(async () => (await readQueue(page)).length, { timeout: 10_000 }).toBe(0);
});

/** Toasts auto-remove after 5 s of real time — assert promptly. */
Then('the save-failed toast is shown', async ({ appPage }) => {
  await expect(appPage.toast(SAVE_FAILED)).toBeVisible();
});

Then('no toast is shown', async ({ page }) => {
  await expect(page.locator('.toast')).toHaveCount(0);
});

/**
 * Re-posts the captured drained body verbatim. The backend dedupes by opId
 * (applied_ops log): ops are reported applied without re-running, so item
 * `updated_at` must stay put.
 */
When('replaying the recorded request applies no changes: {title}', async ({ page }, title) => {
  expect(capturedBody, 'no drained sync request was recorded').not.toBeNull();
  const before = await findItem(page, title);

  const res = await page.request.post('/api/sync', { data: capturedBody! });
  expect(res.ok(), `replay POST failed (${res.status()})`).toBe(true);
  const json = (await res.json()) as { applied: string[] };
  const opIds = capturedBody!.ops.map((op) => op.opId);
  for (const opId of opIds) {
    expect(json.applied, `op ${opId} not reported applied`).toContain(opId);
  }

  const after = await findItem(page, title);
  expect(after.updated_at, 'item was applied twice').toBe(before.updated_at);
});

// ---- Second window: a second device with its own op queue ----

When('the second window opens the board', async ({ secondPage }) => {
  await new AppPage(secondPage).open();
});

When('the second window goes offline', async ({ secondPage }) => {
  await secondPage.context().setOffline(true);
});

When('the second window goes back online', async ({ secondPage }) => {
  await secondPage.context().setOffline(false);
});

/** Reload triggers the initial drain deterministically (same as "I reload the app"). */
When('the second window reloads the app', async ({ secondPage }) => {
  await new AppPage(secondPage).open();
});

When('the second window opens the new-item dialog', async ({ secondPage }) => {
  const board = new BoardPage(secondPage);
  await board.addButton.click();
  await expect(new EditItemPage(secondPage).heading).toBeVisible();
});

When('the second window enters the title "{title}"', async ({ secondPage }, title) => {
  await new EditItemPage(secondPage).titleInput().fill(title);
});

When('the second window saves the item', async ({ secondPage }) => {
  await new EditItemPage(secondPage).saveButton.click();
});