import { expect } from '@playwright/test';
import type { DataTable } from 'playwright-bdd';
import { Given, Then, When } from './fixtures.js';
import { fetchSnapshot } from './api.js';

/**
 * Seeds tags derived from the items table's `tags` column (comma-separated
 * names). Fixed ids `seed-tag-N` by first appearance. Table columns:
 * `title` (required), `tags`, optional `due_at`.
 */
Given('a board with tagged items:', async ({ seed }, dataTable: DataTable) => {
  const rows = dataTable.raw();
  const title = rows[0].indexOf('title');
  const tagsCol = rows[0].indexOf('tags');
  const dueAt = rows[0].indexOf('due_at');

  const tagNames: string[] = [];
  for (const row of rows.slice(1)) {
    const names = tagsCol >= 0 ? row[tagsCol].split(',').map((entry) => entry.trim()).filter(Boolean) : [];
    for (const name of names) {
      if (!tagNames.includes(name)) tagNames.push(name);
    }
  }

  const tags = tagNames.map((name, index) => ({ id: `seed-tag-${index + 1}`, name }));
  const idOfName = new Map(tags.map((tag) => [tag.name, tag.id]));

  const items = rows.slice(1).map((row, index) => {
    const names = tagsCol >= 0 ? row[tagsCol].split(',').map((entry) => entry.trim()).filter(Boolean) : [];
    const ids = names.map((name) => idOfName.get(name));
    expect(ids.every(Boolean), `unknown tag name referenced by row "${row[title]}"`).toBe(true);
    return {
      id: `seed-item-${index + 1}`,
      title: row[title],
      ...(ids.length ? { tags: ids as string[] } : {}),
      ...(dueAt >= 0 && row[dueAt] ? { due_at: row[dueAt] } : {}),
    };
  });

  await seed({ tags, items });
});

When('I create the tag "{name}" in the dialog', async ({ editItemPage, armPrompt }, name) => {
  armPrompt(name);
  await editItemPage.addTagButton.click();
  // Creation immediately selects the new tag chip.
  await expect(editItemPage.tagChip(name)).toHaveCount(1);
});

Then('the tag "{name}" exists', async ({ page }, name) => {
  await expect
    .poll(async () => (await fetchSnapshot(page)).tags.some((tag) => tag.name === name), { timeout: 10_000 })
    .toBe(true);
});

When('I filter the board by the tag "{name}"', async ({ boardPage }, name) => {
  await boardPage.chip(name).click();
});

When('I click the tag chip "{name}" again', async ({ boardPage }, name) => {
  await boardPage.chip(name).click();
});