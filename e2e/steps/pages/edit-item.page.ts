import type { Page } from '@playwright/test';

/**
 * The new-item dialog (the edit dialog is unreachable from the UI — `openEdit(null)`
 * only — so this covers creation exclusively).
 */
export class EditItemPage {
  constructor(readonly page: Page) {}

  get heading() {
    return this.page.getByRole('heading', { name: 'Neuer Eintrag' });
  }

  /** Labels wrap their controls, so accessible-label lookup reaches the inputs. */
  titleInput() {
    return this.page.getByLabel('Titel');
  }

  typeSelect() {
    return this.page.getByLabel('Typ');
  }

  personSelect() {
    // Scope to the open dialog — the shell nav button "Personen" also
    // contains the substring "Person" and would collide.
    return this.page.locator('.backdrop').getByLabel('Person');
  }

  dueInput() {
    return this.page.locator('.backdrop').getByLabel('Fällig am/Uhrzeit');
  }

  repeatSelect() {
    return this.page.getByLabel('Wiederholung');
  }

  notesInput() {
    return this.page.getByLabel('Notizen');
  }

  /** Tag choice chip inside the dialog's tag row. */
  tagChip(name: string) {
    return this.page.locator('.tags .fb-chip', { hasText: name });
  }

  /** Shown only while no tag is selected. */
  get addTagButton() {
    return this.page.getByTestId('tag-button-add');
  }

  get saveButton() {
    return this.page.getByRole('button', { name: 'Speichern' });
  }

  get cancelButton() {
    return this.page.getByRole('button', { name: 'Abbrechen' });
  }
}