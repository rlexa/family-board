import type { Page } from '@playwright/test';

/**
 * Column containers on the board. "today" and "upcoming" are the stacked
 * sublists inside the Termine column; "termine" is the whole Termine column;
 * "aufgaben" is the Aufgaben column. All class-keyed — the columns carry no
 * headings anymore.
 */
export const COLUMN_KEYS = ['today', 'upcoming', 'aufgaben', 'termine'] as const;

export type ColumnName = (typeof COLUMN_KEYS)[number];

export class BoardPage {
  constructor(readonly page: Page) {}

  /** Column container. */
  column(name: ColumnName) {
    if (name === 'termine') {
      return this.page.locator('.col-terms');
    }
    if (name === 'aufgaben') {
      return this.page.locator('.col-tasks');
    }
    return this.page.locator(`.col-terms .col-${name}`);
  }

  /** Occurrence row for a titled item inside a column (substring match). */
  row(name: ColumnName, title: string) {
    return this.column(name).locator('.occ', { hasText: title });
  }

  emptyHint(name: ColumnName) {
    return this.column(name).locator('.empty');
  }

  get addButton() {
    return this.page.getByRole('button', { name: '+ Hinzufügen' });
  }

  /**
   * Filter chip (member) by its accessible name. Chips render with
   * decorative `[ … ]` pseudo-element brackets inside the accessible name,
   * so match the name with optional whitespace inside the brackets.
   */
  chip(name: string) {
    return this.page.getByRole('button', { name: new RegExp(`^\\[\\s*${name}\\s*\\]$`) });
  }

  /** Completion toggle inside a row ("Erledigt umschalten"). */
  checkButton(name: ColumnName, title: string) {
    return this.row(name, title).getByRole('button', { name: 'Erledigt umschalten' });
  }

  /** Trash button inside a row ("Eintrag löschen"). */
  deleteButton(name: ColumnName, title: string) {
    return this.row(name, title).getByRole('button', { name: 'Eintrag löschen' });
  }

  /** Edit button inside a row ("Eintrag bearbeiten"). */
  editButton(name: ColumnName, title: string) {
    return this.row(name, title).getByRole('button', { name: 'Eintrag bearbeiten' });
  }

  /** One-step move-up chevron inside a row ("Nach oben"). */
  moveUpButton(name: ColumnName, title: string) {
    return this.row(name, title).getByRole('button', { name: 'Nach oben' });
  }

  /** One-step move-down chevron inside a row ("Nach unten"). */
  moveDownButton(name: ColumnName, title: string) {
    return this.row(name, title).getByRole('button', { name: 'Nach unten' });
  }

  /** Head segment of a row (title + optional counter) — the expand/collapse
   * toggle ("Eintrag aufklappen/zuklappen"). Every row type has one; for
   * Aufgabe rows it additionally reveals the sub-point list. */
  expandButton(name: ColumnName, title: string) {
    return this.row(name, title).locator('.task-head');
  }

  /** Expanded row tile (`.occ.expanded` floor + wrapped title). */
  expandedRow(name: ColumnName, title: string) {
    return this.column(name).locator('.occ.expanded', { hasText: title });
  }

  /** Done counter after the title of a sub-point row ("1 / 3"). */
  progress(name: ColumnName, title: string) {
    return this.row(name, title).locator('.task-progress');
  }

  /** Expanded sub-point row by its title text (substring match). */
  substep(name: ColumnName, title: string, text: string) {
    return this.row(name, title).locator('.substep', { hasText: text });
  }

  /** Check button inside a sub-point row ("Teilschritt umschalten"). */
  substepCheck(name: ColumnName, title: string, text: string) {
    return this.substep(name, title, text).getByRole('button', { name: 'Teilschritt umschalten' });
  }

  get deleteConfirm() {
    return this.page.getByTestId('occ-delete-confirm');
  }

  get deleteCancel() {
    return this.page.getByTestId('occ-delete-cancel');
  }
}