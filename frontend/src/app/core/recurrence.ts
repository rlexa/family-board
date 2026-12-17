import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { RecurrenceDto } from 'generated-sources/family-board/models/recurrence-dto';
import { dateToLocalDayDate, dateToLocalWeekday } from '../shared/date/day.js';
import { addLocalDays, addLocalMonths, addLocalWeeks } from '../shared/date/mutate.js';

/** Client-only: an item expanded into an occurrence within a visible range. */
export interface Occurrence {
  at: Date;
  item: ItemDto;
}

export function parseRecurrence(json: string | null) {
  if (!json) return null;
  try {
    const rec = JSON.parse(json) as RecurrenceDto;
    if (!rec || typeof rec.freq !== 'string') return null;
    return rec;
  } catch {
    return null;
  }
}

export function serializeRecurrence(freq: RecurrenceDto['freq'] | null, interval = 1) {
  if (!freq) return null;
  return JSON.stringify({ freq, interval });
}

function matches(date: Date, rec: RecurrenceDto) {
  if (rec.freq === 'weekly' && rec.byDow !== undefined) return dateToLocalWeekday(date) === rec.byDow;
  if (rec.freq === 'monthly' && rec.byDom !== undefined) return dateToLocalDayDate(date) === rec.byDom;
  return true;
}

function advance(date: Date, rec: RecurrenceDto) {
  const interval = rec.interval ?? 1;
  switch (rec.freq) {
    case 'daily':
      return addLocalDays(interval)(date);
    case 'weekly':
      return addLocalWeeks(interval)(date);
    case 'monthly':
      return addLocalMonths(interval)(date);
    // 12×months keeps the historical setMonth rollover behavior (e.g. Feb 29 → Mar 1).
    case 'yearly':
      return addLocalMonths(12 * interval)(date);
  }
}

/**
 * Expand an item's occurrences within [start, end]. Items without a
 * recurrence contribute their due date when it falls in range. Bounded to
 * avoid runaway loops.
 */
export function occurrencesInRange(item: ItemDto, start: Date, end: Date) {
  if (!item.due_at) return [];
  const base = new Date(item.due_at);
  const rec = parseRecurrence(item.recurrence);
  const out: Occurrence[] = [];

  if (!rec) {
    if (base >= start && base <= end) out.push({ at: base, item });
    return out;
  }

  let cur = new Date(base);
  let guard = 0;
  while (cur < start && guard++ < 400) cur = advance(cur, rec);
  while (cur <= end && guard++ < 800) {
    if (matches(cur, rec)) out.push({ at: new Date(cur), item });
    cur = advance(cur, rec);
  }
  return out;
}
