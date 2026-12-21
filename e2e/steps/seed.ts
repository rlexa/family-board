import type { DataTable } from 'playwright-bdd';
import type { components } from '../generated/test-schema.js';

type SeedItemDto = components['schemas']['SeedItemDto'];
type SeedMemberDto = components['schemas']['SeedMemberDto'];
type SeedRequestDto = components['schemas']['SeedRequestDto'];
type SeedSubstepDto = components['schemas']['SeedSubstepDto'];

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
 * `due_at`, `type`, `recurrence` (JSON string), `completed_at`,
 * `substeps` (JSON array of sub-point titles → ordered, undone substeps).
 * Fixed ids keep seeds deterministic across runs.
 */
export function itemsFromTable(dataTable: DataTable): { items: SeedItemDto[]; substeps: SeedSubstepDto[] } {
  const rows = tableRows(dataTable);
  const title = col(rows, 'title');
  const dueAt = col(rows, 'due_at');
  const type = col(rows, 'type');
  const recurrence = col(rows, 'recurrence');
  const completedAt = col(rows, 'completed_at');
  const substeps = col(rows, 'substeps');

  const items = rows.slice(1).map((row, index) => ({
    id: `seed-item-${index + 1}`,
    title: row[title],
    ...(dueAt >= 0 && row[dueAt] ? { due_at: row[dueAt] } : {}),
    ...(type >= 0 && row[type] ? { type: row[type] as SeedItemDto['type'] } : {}),
    ...(recurrence >= 0 && row[recurrence] ? { recurrence: row[recurrence] } : {}),
    ...(completedAt >= 0 && row[completedAt] ? { completed_at: row[completedAt] } : {}),
  }));

  const substepDocs: SeedSubstepDto[] = [];
  if (substeps >= 0) {
    rows.slice(1).forEach((row, index) => {
      const titles = row[substeps] ? (JSON.parse(row[substeps]) as string[]) : [];
      titles.forEach((subPoint, position) => {
        substepDocs.push({
          id: `seed-substep-${index + 1}-${position}`,
          item_id: `seed-item-${index + 1}`,
          title: subPoint,
        });
      });
    });
  }

  return { items, substeps: substepDocs };
}

/** Members from a Gherkin table (`name` column). Fixed ids `seed-member-N`. */
export function membersFromTable(dataTable: DataTable): SeedMemberDto[] {
  const rows = tableRows(dataTable);
  const name = col(rows, 'name');
  return rows.slice(1).map((row, index) => ({ id: `seed-member-${index + 1}`, name: row[name] }));
}

/** Combines an items table with optional members into one seed doc. */
export function seedDoc(items: SeedItemDto[], members: SeedMemberDto[] = []): SeedRequestDto {
  return { items, members };
}