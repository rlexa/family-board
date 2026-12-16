import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { RecurrenceDto } from 'generated-sources/family-board/models/recurrence-dto';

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

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function matches(date: Date, rec: RecurrenceDto) {
  if (rec.freq === 'weekly' && rec.byDow !== undefined) return date.getDay() === rec.byDow;
  if (rec.freq === 'monthly' && rec.byDom !== undefined) return date.getDate() === rec.byDom;
  return true;
}

function advance(date: Date, rec: RecurrenceDto) {
  const interval = rec.interval ?? 1;
  switch (rec.freq) {
    case 'daily':
      return addDays(date, interval);
    case 'weekly':
      return addDays(date, 7 * interval);
    case 'monthly':
      return addMonths(date, interval);
    case 'yearly':
      return addMonths(date, 12 * interval);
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

export function startOfDay(date: Date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

export function endOfDay(date: Date) {
  const day = new Date(date);
  day.setHours(23, 59, 59, 999);
  return day;
}
