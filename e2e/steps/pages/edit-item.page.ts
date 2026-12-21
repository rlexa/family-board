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

  /** Sub-point draft input ("Teilschritt hinzufügen…"). */
  substepInput() {
    return this.page.getByPlaceholder('Teilschritt hinzufügen…');
  }

  /** Drafted sub-point row inside the dialog's substep list. */
  substepRow(text: string) {
    return this.page.locator('.backdrop .substeps .substep', { hasText: text });
  }

  get saveButton() {
    return this.page.getByRole('button', { name: 'Speichern' });
  }

  get cancelButton() {
    return this.page.getByRole('button', { name: 'Abbrechen' });
  }
}