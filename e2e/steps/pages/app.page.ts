import type { Page } from '@playwright/test';

/** App shell: clock button, side navigation, settings entry, toasts, idle views. */
export class AppPage {
  constructor(readonly page: Page) {}

  /** Loads the app and waits until the shell rendered (clock button present). */
  async open(): Promise<void> {
    await this.page.goto('/');
    await this.page.getByTestId('clock').waitFor();
  }

  get clock() {
    return this.page.getByTestId('clock');
  }

  get settingsButton() {
    return this.page.getByTestId('settings-button');
  }

  get navDashboard() {
    return this.page.getByTestId('nav-dashboard');
  }

  get navMembers() {
    return this.page.getByTestId('nav-members');
  }

  get nightClock() {
    return this.page.locator('.night-clock');
  }

  get slideshow() {
    return this.page.locator('fb-slideshow');
  }

  toast(text: string) {
    return this.page.locator('.toast', { hasText: text });
  }
}