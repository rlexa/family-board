import { expect } from '@playwright/test';
import type { DataTable } from 'playwright-bdd';
import { Given, Then, When } from './fixtures.js';
import { findItemOrNull } from './api.js';
import { membersFromTable } from './seed.js';

Given('members:', async ({ seed }, dataTable) => {
  await seed({ members: membersFromTable(dataTable) });
});

/**
 * Seeds members plus items owned by them. Table columns: `member`, `item`.
 * Fixed ids `seed-member-N` / `seed-item-N` by first appearance.
 */
Given('members owning items:', async ({ seed }, dataTable: DataTable) => {
  const rows = dataTable.raw();
  const memberCol = rows[0].indexOf('member');
  const itemCol = rows[0].indexOf('item');

  const memberNames: string[] = [];
  for (const row of rows.slice(1)) {
    const name = row[memberCol];
    if (!memberNames.includes(name)) memberNames.push(name);
  }
  const members = memberNames.map((name, index) => ({ id: `seed-member-${index + 1}`, name }));
  const idOfName = new Map(members.map((member) => [member.name, member.id]));

  const items = rows.slice(1).map((row, index) => ({
    id: `seed-item-${index + 1}`,
    title: row[itemCol],
    person_id: idOfName.get(row[memberCol]) ?? null,
  }));

  await seed({ members, items });
});

When('I open the members page', async ({ appPage }) => {
  await appPage.navMembers.click();
});

When('I open the add-member form', async ({ membersPage }) => {
  await membersPage.addButton.click();
  await expect(membersPage.nameInput).toBeVisible();
});

When('I type the name "{name}"', async ({ membersPage }, name) => {
  await membersPage.nameInput.fill(name);
});

When('I submit the add-member form', async ({ membersPage }) => {
  await membersPage.saveButton.click();
});

Then('the member "{name}" is listed', async ({ membersPage }, name) => {
  await expect(membersPage.tile(name)).toHaveCount(1);
});

/** Client-side duplicate check (case-insensitive trim) surfaces the error. */
Then('the name-taken error is shown', async ({ membersPage }) => {
  // innerText, not textContent: the typewriter ghost reserves the hidden full
  // text, so textContent would carry it duplicated alongside the typed layer.
  await expect(membersPage.nameTakenError).toHaveText('Dieser Name ist bereits vergeben.', { useInnerText: true });
});

When('I delete the member "{name}"', async ({ membersPage }, name) => {
  await membersPage.deleteButton(name).click();
});

/** Activates the member filter chip on the board. */
When('I filter the board by the member "{name}"', async ({ boardPage }, name) => {
  await boardPage.chip(name).click();
});

When('I confirm the member deletion', async ({ membersPage }) => {
  await membersPage.deleteConfirm.click();
});

Then('the member "{name}" is gone', async ({ membersPage }, name) => {
  await expect(membersPage.tile(name)).toHaveCount(0);
});

/** Backend cascade: deleting a member removes their owned items. */
Then('the item "{title}" owned by the member is gone', async ({ page }, title) => {
  await expect.poll(() => findItemOrNull(page, title), { timeout: 10_000 }).toBeNull();
});