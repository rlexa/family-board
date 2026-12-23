import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.js';
import { findItem, findItemOrNull, findSubstepOrNull } from './api.js';
import type { ColumnName } from './pages/board.page.js';

const COLUMNS: ColumnName[] = ['today', 'upcoming', 'aufgaben'];

function asColumn(name: string): ColumnName {
  if (!COLUMNS.includes(name as ColumnName)) {
    throw new Error(`unknown column "${name}"`);
  }
  return name as ColumnName;
}

Given('an empty board', async ({ seed }) => {
  await seed({});
});

/** Opens the item dialog — new-item (add button) or edit (row edit button). */
When('I open the new-item dialog', async ({ boardPage, editItemPage }) => {
  await boardPage.addButton.click();
  await expect(editItemPage.heading).toBeVisible();
});

/** Opens the edit dialog for a row item; the form arrives pre-filled.
 * The edit button is expansion-only, so the row is opened first. */
When('I edit the "{title}" item in the "{column}" column', async ({ boardPage, editItemPage }, title, column) => {
  await boardPage.expandButton(asColumn(column), title).click();
  await boardPage.editButton(asColumn(column), title).click();
  await expect(editItemPage.heading).toBeVisible();
});

/** Create-mode affordance: the title input is focused once the dialog opens. */
Then('the title input is focused', async ({ editItemPage }) => {
  await expect(editItemPage.titleInput()).toBeFocused();
});

/** Edit-mode invariant: the type select is locked to the item's type. */
Then('the type select is disabled', async ({ editItemPage }) => {
  await expect(editItemPage.typeSelect()).toBeDisabled();
});

/** Edit-mode invariant: deletion is a board action with confirmation, never
 * offered inside the dialog. */
Then('the dialog offers no delete button', async ({ editItemPage }) => {
  await expect(editItemPage.deleteButton()).toHaveCount(0);
});

When('I enter the title "{title}"', async ({ editItemPage }, title) => {
  await editItemPage.titleInput().fill(title);
});

When('I choose the type "{type}"', async ({ editItemPage }, type) => {
  await editItemPage.typeSelect().selectOption(type === 'Termin' ? 'event' : 'todo');
});

When('I assign the item to member "{name}"', async ({ editItemPage }, name) => {
  await editItemPage.personSelect().selectOption({ label: name });
});

/** datetime-local wall-clock input, parsed as Berlin local ("2026-12-16T14:00"). */
When('I set the due date to "{datetime}"', async ({ editItemPage }, datetime) => {
  await editItemPage.dueInput().fill(datetime);
});

When('I save the item', async ({ editItemPage }) => {
  await editItemPage.saveButton.click();
});

/** Types a sub-point into the draft input and commits it with Enter. */
When('I draft the sub-point "{text}"', async ({ editItemPage }, text) => {
  await editItemPage.substepInput().fill(text);
  await editItemPage.substepInput().press('Enter');
});

/** Drafted sub-point row inside the still-open dialog. */
Then('the dialog shows the drafted sub-point "{text}"', async ({ editItemPage }, text) => {
  await expect(editItemPage.substepRow(text)).toHaveCount(1);
});

/** Server-side persistence — the optimistic row counter can mask a rejected
 *  op, so poll /api/state for the substep row itself. */
Then('the Aufgabe "{title}" has the saved sub-point "{text}"', async ({ page }, title, text) => {
  await expect.poll(() => findSubstepOrNull(page, title, text), { timeout: 10_000 }).not.toBeNull();
});

Then('the item "{title}" exists', async ({ page }, title) => {
  await expect.poll(() => findItemOrNull(page, title), { timeout: 10_000 }).not.toBeNull();
});

Then('the item "{title}" does not exist', async ({ page }, title) => {
  await expect.poll(() => findItemOrNull(page, title), { timeout: 10_000 }).toBeNull();
});

/** "2026-12-16T14:00" Berlin local → UTC ISO (December = UTC+1). */
function localToIso(datetime: string): string {
  const [datePart, timePart] = datetime.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hh, mm] = (timePart ?? '00:00').split(':').map(Number);
  return new Date(Date.UTC(year, month - 1, day, hh - 1, mm)).toISOString();
}

Then('the item "{title}" is due at "{datetime}"', async ({ page }, title, datetime) => {
  const item = await findItem(page, title);
  expect(item.due_at).toBe(localToIso(datetime));
});

Then('the item "{title}" has no due date', async ({ page }, title) => {
  const item = await findItem(page, title);
  expect(item.due_at).toBeNull();
});

/** Bucket ordering value, as persisted server-side. */
Then('the item "{title}" has priority {value}', async ({ page }, title, value) => {
  const item = await findItem(page, title);
  expect(item.priority).toBe(Number(value));
});

/** Form invariant checks for the new-item dialog. */
Then('the dialog does not offer a due date field', async ({ editItemPage }) => {
  await expect(editItemPage.dueInput()).toHaveCount(0);
});

Then('the dialog stays open', async ({ editItemPage }) => {
  await expect(editItemPage.heading).toBeVisible();
});

When('I toggle completion of "{title}" in the "{column}" column', async ({ boardPage }, title, column) => {
  await boardPage.checkButton(asColumn(column), title).click();
});

Then('the item "{title}" is marked completed', async ({ page }, title) => {
  await expect
    .poll(async () => (await findItemOrNull(page, title))?.completed_at ?? null, { timeout: 10_000 })
    .not
    .toBeNull();
});

Then('the item "{title}" is not marked completed', async ({ page }, title) => {
  await expect
    .poll(async () => (await findItemOrNull(page, title))?.completed_at ?? null, { timeout: 10_000 })
    .toBeNull();
});

When('I delete "{title}" from the "{column}" column', async ({ boardPage }, title, column) => {
  // The delete button is expansion-only — open the row first.
  await boardPage.expandButton(asColumn(column), title).click();
  await boardPage.deleteButton(asColumn(column), title).click();
});

When('I confirm the deletion', async ({ boardPage }) => {
  await boardPage.deleteConfirm.click();
});

When('I cancel the deletion', async ({ boardPage }) => {
  await boardPage.deleteCancel.click();
});