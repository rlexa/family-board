import { expect } from '@playwright/test';
import { Then, When } from './fixtures.js';
import { FROZEN_NIGHT } from './reference.js';

/** Clock click enters the idle view immediately (trigger$ maps true, no debounce). */
When('I click the clock', async ({ appPage }) => {
  await appPage.clock.click();
});

Then('the slideshow is shown', async ({ appPage }) => {
  await expect(appPage.slideshow).toBeVisible();
});

Then('the slideshow shows the photo "{name}"', async ({ page }, name) => {
  await expect(page.locator(`fb-slideshow img[alt="${name}"]`)).toHaveCount(1);
});

/** Real 15 s interval fires exactly one rotation tick. */
When('I fast-forward 15 seconds', async ({ page }) => {
  await page.clock.fastForward(15_000);
});

/** Night window: re-install the frozen night instant, then reload the app. */
When('I switch to the night clock', async ({ page, appPage }) => {
  await page.clock.install({ time: FROZEN_NIGHT });
  await appPage.open();
});

Then('the night clock shows "{time}"', async ({ appPage }, time) => {
  await expect(appPage.nightClock).toContainText(time);
});

Then('no slideshow is shown', async ({ appPage }) => {
  await expect(appPage.slideshow).toHaveCount(0);
});