import { expect } from '@playwright/test';
import { findSubstepOrNull } from './api.js';
import { Given, Then, When } from './fixtures.js';
import type { ColumnName } from './pages/board.page.js';
import { itemsFromTable } from './seed.js';

const COLUMN_KEYS: ColumnName[] = ['today', 'upcoming', 'aufgaben', 'termine'];

function asColumn(name: string): ColumnName {
  if (!COLUMN_KEYS.includes(name as ColumnName)) {
    throw new Error(`unknown column "${name}" (expected ${COLUMN_KEYS.join(', ')})`);
  }
  return name as ColumnName;
}

Given('a board with:', async ({ seed }, dataTable) => {
  const { items, substeps } = itemsFromTable(dataTable);
  await seed({ items, substeps });
});

When('I open the board', async ({ appPage }) => {
  await appPage.open();
});

Then('the "{column}" column contains the item "{title}"', async ({ boardPage }, column, title) => {
  await expect(boardPage.row(asColumn(column), title)).toHaveCount(1);
});

Then('the "{column}" column does not contain the item "{title}"', async ({ boardPage }, column, title) => {
  await expect(boardPage.row(asColumn(column), title)).toHaveCount(0);
});

/** One-step move of an Aufgabe via its chevron button. */
When('I move the "{title}" Aufgabe up', async ({ boardPage }, title) => {
  await boardPage.moveUpButton('aufgaben', title).click();
});

When('I move the "{title}" Aufgabe down', async ({ boardPage }, title) => {
  await boardPage.moveDownButton('aufgaben', title).click();
});

/** No move chevrons render inside the row (filters suppress ordering UI). */
Then('the "{column}" row "{title}" has no move buttons', async ({ boardPage }, column, title) => {
  await expect(boardPage.moveUpButton(asColumn(column), title)).toHaveCount(0);
  await expect(boardPage.moveDownButton(asColumn(column), title)).toHaveCount(0);
});

/** Edit/delete affordances are expansion-only — absent while the row is closed. */
Then('the "{column}" row "{title}" has no edit button', async ({ boardPage }, column, title) => {
  await expect(boardPage.editButton(asColumn(column), title)).toHaveCount(0);
});

Then('the "{column}" row "{title}" shows the edit button', async ({ boardPage }, column, title) => {
  await expect(boardPage.editButton(asColumn(column), title)).toHaveCount(1);
});

Then('the "{column}" row "{title}" has no delete button', async ({ boardPage }, column, title) => {
  await expect(boardPage.deleteButton(asColumn(column), title)).toHaveCount(0);
});

Then('the "{column}" row "{title}" shows the delete button', async ({ boardPage }, column, title) => {
  await expect(boardPage.deleteButton(asColumn(column), title)).toHaveCount(1);
});

/** Rows within a column, ordered by their rendered titles. */
Then('the "{column}" column lists the items in the order: {titles}', async ({ boardPage }, column, titles) => {
  const ordered = titles
    .split(',')
    .map((entry: string) => entry.trim())
    .filter(Boolean);
  // Moves apply optimistically and are confirmed by the server echo, so the
  // rendered order settles after the click resolves — poll instead of racing.
  const locator = boardPage.column(asColumn(column)).locator('.occ .title');
  await expect
    .poll(
      async () => {
        // innerText, not textContent: the typewriter ghost reserves the hidden
        // full text, so textContent would carry it duplicated alongside the
        // typed layer.
        const rendered = await locator.evaluateAll((els) => els.map((el) => el.innerText));
        return rendered.filter((text) => ordered.includes(text.trim()));
      },
      { timeout: 10_000 },
    )
    .toEqual(ordered);
});

/** The row's time label contains the given time (de-DE rendering). */
Then('the "{column}" row "{title}" shows the time "{time}"', async ({ boardPage }, column, title, time) => {
  await expect(boardPage.row(asColumn(column), title).locator('.time')).toContainText(time);
});

/** The row's full label text (de-DE rendering, e.g. "So 20.12 23:20"). */
Then('the "{column}" row "{title}" shows the label "{label}"', async ({ boardPage }, column, title, label) => {
  // innerText, not textContent: the typewriter ghost reserves the hidden full
  // text, so textContent would carry it duplicated alongside the typed layer.
  await expect(boardPage.row(asColumn(column), title).locator('.time')).toHaveText(label, { useInnerText: true });
});

/** All-day items render no `.time` span in the today column. */
Then('the "{column}" row "{title}" shows no time', async ({ boardPage }, column, title) => {
  await expect(boardPage.row(asColumn(column), title).locator('.time')).toHaveCount(0);
});

/** Empty-column hint paragraph (e.g. "Nichts geplant."). */
Then('the "{column}" column shows the hint "{text}"', async ({ boardPage }, column, text) => {
  // innerText, not textContent: the typewriter ghost reserves the hidden full
  // text, so textContent would carry it duplicated alongside the typed layer.
  await expect(boardPage.emptyHint(asColumn(column))).toHaveText(text, { useInnerText: true });
});

/** The Termine column renders no hint while any stack still has events. */
Then('the "{column}" column shows no empty hint', async ({ boardPage }, column) => {
  await expect(boardPage.emptyHint(asColumn(column))).toHaveCount(0);
});

/** Toggle-click on the Aufgabe head segment (title + counter): expands the sub-point list, collapses on a second click. */
When('I click the title of the Aufgabe "{title}"', async ({ boardPage }, title) => {
  await boardPage.expandButton('aufgaben', title).click();
});

/** Toggle-click on any row's head segment (every row type carries one). */
When('I click the title of the "{column}" row "{title}"', async ({ boardPage }, column, title) => {
  await boardPage.expandButton(asColumn(column), title).click();
});

/** Row tile carries the expanded class (1.5× floor, wrapped title). */
Then('the "{column}" row "{title}" is expanded', async ({ boardPage }, column, title) => {
  await expect(boardPage.expandedRow(asColumn(column), title)).toHaveCount(1);
});

/** Row tile carries no expanded class. */
Then('the "{column}" row "{title}" is not expanded', async ({ boardPage }, column, title) => {
  await expect(boardPage.expandedRow(asColumn(column), title)).toHaveCount(0);
});

/** Toggle-click on the counter inside the head — proves the whole segment is the hit area. */
When('I click the counter of the Aufgabe "{title}"', async ({ boardPage }, title) => {
  await boardPage.progress('aufgaben', title).click();
});

/**
 * Flips the done state of one sub-point inside an expanded Aufgabe row. The
 * toggle applies optimistically and is confirmed by the server echo, so poll
 * for the flip instead of racing the drain with the next step (a reload).
 */
When('I toggle the sub-point "{text}" of the Aufgabe "{title}"', async ({ page, boardPage }, text, title) => {
  const before = (await findSubstepOrNull(page, title, text))?.done ?? -1;
  await boardPage.substepCheck('aufgaben', title, text).click();
  await expect
    .poll(async () => (await findSubstepOrNull(page, title, text))?.done ?? null, { timeout: 10_000 })
    .not
    .toBe(before);
});

/** Done counter rendered after the title ("1 / 3"). */
Then('the Aufgabe "{title}" shows counter "{count}"', async ({ boardPage }, title, count) => {
  // innerText, not textContent: the typewriter ghost reserves the hidden full
  // text, so textContent would carry it duplicated alongside the typed layer.
  await expect(boardPage.progress('aufgaben', title)).toContainText(count, { useInnerText: true });
});

/** One sub-point row inside the expanded list (substring match). */
Then('the Aufgabe "{title}" shows the sub-point "{text}"', async ({ boardPage }, title, text) => {
  await expect(boardPage.substep('aufgaben', title, text)).toHaveCount(1);
});

/** No sub-point list rendered (collapsed row or sub-point-less row). */
Then('the Aufgabe "{title}" shows no sub-points', async ({ boardPage }, title) => {
  await expect(boardPage.row('aufgaben', title).locator('.substeps')).toHaveCount(0);
});