import type { Page } from '@playwright/test';

/** Theme option labels mirror `translations.settings` (de-DE). */
export const THEME_OPTIONS = {
  dunkel: 'dark',
  dunkelgrun: 'dark-green',
  dunkelamber: 'dark-amber',
  hell: 'light',
} as const;

export type ThemeLabel = keyof typeof THEME_OPTIONS;

export class SettingsPage {
  constructor(readonly page: Page) {}

  get heading() {
    return this.page.getByRole('heading', { name: 'Einstellungen' });
  }

  /** Single theme `<select>`; labels wrap it. */
  themeSelect() {
    return this.page.getByLabel('Theme');
  }

  /** Backdrop around the dialog — clicking it cancels (closes settings). */
  get backdrop() {
    return this.page.locator('.backdrop');
  }

  /** `<html data-theme>` mirror maintained by the DiTheme factory. */
  htmlTheme(): Promise<string | null> {
    return this.page.evaluate(() => document.documentElement.dataset.theme ?? null);
  }
}