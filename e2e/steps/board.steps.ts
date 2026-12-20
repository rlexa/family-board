import { expect } from '@playwright/test';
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
  await seed({ items: itemsFromTable(dataTable) });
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

/** Rows within a column, ordered by their rendered titles. */
Then('the "{column}" column lists the items in the order: {titles}', async ({ boardPage }, column, titles) => {
  const ordered = titles
    .split(',')
    .map((entry: string) => entry.trim())
    .filter(Boolean);
  const rendered = await boardPage.column(asColumn(column)).locator('.occ .title').allTextContents();
  const matched = rendered.filter((text) => ordered.includes(text.trim()));
  expect(matched).toEqual(ordered);
});

/** The row's time label contains the given time (de-DE rendering). */
Then('the "{column}" row "{title}" shows the time "{time}"', async ({ boardPage }, column, title, time) => {
  await expect(boardPage.row(asColumn(column), title).locator('.time')).toContainText(time);
});

/** The row's full label text (de-DE rendering, e.g. "So 20.12 23:20"). */
Then('the "{column}" row "{title}" shows the label "{label}"', async ({ boardPage }, column, title, label) => {
  await expect(boardPage.row(asColumn(column), title).locator('.time')).toHaveText(label);
});

/** All-day items render no `.time` span in the today column. */
Then('the "{column}" row "{title}" shows no time', async ({ boardPage }, column, title) => {
  await expect(boardPage.row(asColumn(column), title).locator('.time')).toHaveCount(0);
});

/** Empty-column hint paragraph (e.g. "Nichts geplant."). */
Then('the "{column}" column shows the hint "{text}"', async ({ boardPage }, column, text) => {
  await expect(boardPage.emptyHint(asColumn(column))).toHaveText(text);
});

/** The Termine column renders no hint while any stack still has events. */
Then('the "{column}" column shows no empty hint', async ({ boardPage }, column) => {
  await expect(boardPage.emptyHint(asColumn(column))).toHaveCount(0);
});