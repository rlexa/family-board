import type { Page } from '@playwright/test';

/**
 * The item dialog — shared by creation ("Neuer Eintrag") and editing
 * ("Eintrag bearbeiten", heading equal to the row edit button's label). In
 * edit mode the type select is locked to the item's existing type and the
 * dialog offers no delete action — deletion happens on the board row with
 * confirmation.
 */
export class EditItemPage {
  constructor(readonly page: Page) {}

  get heading() {
    return this.page.getByRole('heading', { name: /Neuer Eintrag|Eintrag bearbeiten/ });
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

  /** Sub-point draft input ("Teilschritt hinzufügen…"). */
  substepInput() {
    return this.page.getByPlaceholder('Teilschritt hinzufügen…');
  }

  /** Drafted sub-point row inside the dialog's substep list. */
  substepRow(text: string) {
    return this.page.locator('.backdrop .substeps .substep', { hasText: text });
  }

  /** Delete button inside the dialog — must not exist anymore. */
  deleteButton() {
    return this.page.locator('.backdrop').getByRole('button', { name: 'Löschen' });
  }

  get saveButton() {
    return this.page.getByRole('button', { name: 'Speichern' });
  }

  get cancelButton() {
    return this.page.getByRole('button', { name: 'Abbrechen' });
  }
}