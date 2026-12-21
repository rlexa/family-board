import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Minimal view of the product `SnapshotDto` — e2e stays product-agnostic. */
export interface StateItem {
  completed_at: string | null;
  created_at: string;
  deleted: number;
  due_at: string | null;
  id: string;
  notes: string;
  person_id: string | null;
  priority: number;
  recurrence: string | null;
  title: string;
  type: string;
  updated_at: string;
}

/** Minimal view of the snapshot `SubstepDto` — e2e stays product-agnostic. */
export interface StateSubstep {
  done: number;
  id: string;
  item_id: string;
  position: number;
  title: string;
}

/** Fetches `/api/state` and returns the item list. */
export async function fetchItems(page: Page): Promise<StateItem[]> {
  const res = await page.request.get('/api/state');
  expect(res.ok(), `GET /api/state failed (${res.status()})`).toBe(true);
  const snapshot = (await res.json()) as { items: StateItem[] };
  return snapshot.items;
}

/** Finds the live (non-tombstoned) item by exact title, asserting existence. */
export async function findItem(page: Page, title: string): Promise<StateItem> {
  const item = await findItemOrNull(page, title);
  expect(item, `item "${title}" not found in state`).toBeDefined();
  return item!;
}

/** Live item by exact title, or null when absent/tombstoned (poll-friendly). */
export async function findItemOrNull(page: Page, title: string): Promise<StateItem | null> {
  const items = await fetchItems(page);
  return items.find((candidate) => candidate.title === title && candidate.deleted === 0) ?? null;
}

/** Live substep by item title + substep title, or null (poll-friendly). */
export async function findSubstepOrNull(page: Page, itemTitle: string, substepTitle: string): Promise<StateSubstep | null> {
  const res = await page.request.get('/api/state');
  expect(res.ok(), `GET /api/state failed (${res.status()})`).toBe(true);
  const snapshot = (await res.json()) as { items: StateItem[]; substeps: StateSubstep[] };
  const item = snapshot.items.find((candidate) => candidate.title === itemTitle && candidate.deleted === 0);
  if (!item) {
    return null;
  }
  return snapshot.substeps.find((substep) => substep.item_id === item.id && substep.title === substepTitle) ?? null;
}