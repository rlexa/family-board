import type { DataTable } from 'playwright-bdd';
import type { components } from '../generated/test-schema.js';

type SeedItemDto = components['schemas']['SeedItemDto'];
type SeedMemberDto = components['schemas']['SeedMemberDto'];
type SeedRequestDto = components['schemas']['SeedRequestDto'];
type SeedTagDto = components['schemas']['SeedTagDto'];

/**
 * Raw table rows including the header row. `DataTable.rows()` drops the
 * header, so we use `raw()` and treat row 0 as the header ourselves.
 */
function tableRows(dataTable: DataTable): string[][] {
  return dataTable.raw();
}

/** Index of a named column in the table's header row (-1 when absent). */
function col(rows: string[][], name: string): number {
  return rows[0].indexOf(name);
}

/**
 * Items from a Gherkin table. Recognized columns: `title` (required),
 * `due_at`, `type`, `recurrence` (JSON string), `completed_at`. Fixed ids
 * keep seeds deterministic across runs.
 */
export function itemsFromTable(dataTable: DataTable): SeedItemDto[] {
  const rows = tableRows(dataTable);
  const title = col(rows, 'title');
  const dueAt = col(rows, 'due_at');
  const type = col(rows, 'type');
  const recurrence = col(rows, 'recurrence');
  const completedAt = col(rows, 'completed_at');

  return rows.slice(1).map((row, index) => ({
    id: `seed-item-${index + 1}`,
    title: row[title],
    ...(dueAt >= 0 && row[dueAt] ? { due_at: row[dueAt] } : {}),
    ...(type >= 0 && row[type] ? { type: row[type] as SeedItemDto['type'] } : {}),
    ...(recurrence >= 0 && row[recurrence] ? { recurrence: row[recurrence] } : {}),
    ...(completedAt >= 0 && row[completedAt] ? { completed_at: row[completedAt] } : {}),
  }));
}

/** Tags from a Gherkin table (`name` column). Fixed ids `seed-tag-N`. */
export function tagsFromTable(dataTable: DataTable): SeedTagDto[] {
  const rows = tableRows(dataTable);
  const name = col(rows, 'name');
  return rows.slice(1).map((row, index) => ({ id: `seed-tag-${index + 1}`, name: row[name] }));
}

/** Members from a Gherkin table (`name` column). Fixed ids `seed-member-N`. */
export function membersFromTable(dataTable: DataTable): SeedMemberDto[] {
  const rows = tableRows(dataTable);
  const name = col(rows, 'name');
  return rows.slice(1).map((row, index) => ({ id: `seed-member-${index + 1}`, name: row[name] }));
}

/** Combines an items table with optional members/tags into one seed doc. */
export function seedDoc(items: SeedItemDto[], members: SeedMemberDto[] = []): SeedRequestDto {
  return { items, members };
}