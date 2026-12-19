import { expect } from '@playwright/test';
import { Then, When } from './fixtures.js';
import { THEME_OPTIONS } from './pages/settings.page.js';

When('I open the app', async ({ appPage }) => {
  await appPage.open();
});

When('I open the settings dialog', async ({ appPage, settingsPage }) => {
  await appPage.settingsButton.click();
  await expect(settingsPage.heading).toBeVisible();
});

/** Theme value: dark | dark-green | dark-amber | light. */
When('I select the theme "{label}"', async ({ settingsPage }, label) => {
  const key = label.toLowerCase().replace('ü', 'u');
  const value = THEME_OPTIONS[key as keyof typeof THEME_OPTIONS];
  if (!value) {
    throw new Error(`unknown theme label "${label}" (expected ${Object.keys(THEME_OPTIONS).join(', ')})`);
  }
  await settingsPage.themeSelect().selectOption(value);
});

Then('the page theme is "{value}"', async ({ settingsPage }, value) => {
  await expect.poll(() => settingsPage.htmlTheme(), { timeout: 5_000 }).toBe(value);
});

When('I reload the app', async ({ appPage }) => {
  await appPage.open();
});

When('I click the backdrop', async ({ settingsPage }) => {
  // The dialog stops propagation, so click away from its centre.
  await settingsPage.backdrop.click({ position: { x: 10, y: 10 } });
});

Then('the settings dialog is closed', async ({ settingsPage }) => {
  await expect(settingsPage.heading).toHaveCount(0);
});