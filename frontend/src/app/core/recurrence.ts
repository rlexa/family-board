import type { Item, Occurrence, Recurrence } from "./models.js";

export function parseRecurrence(json: string | null): Recurrence | null {
  if (!json) return null;
  try {
    const r = JSON.parse(json) as Recurrence;
    if (!r || typeof r.freq !== "string") return null;
    return r;
  } catch {
    return null;
  }
}

export function serializeRecurrence(freq: Recurrence["freq"] | null, interval = 1): string | null {
  if (!freq) return null;
  return JSON.stringify({ freq, interval });
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function matches(date: Date, r: Recurrence): boolean {
  if (r.freq === "weekly" && r.byDow !== undefined) return date.getDay() === r.byDow;
  if (r.freq === "monthly" && r.byDom !== undefined) return date.getDate() === r.byDom;
  return true;
}

function advance(date: Date, r: Recurrence): Date {
  switch (r.freq) {
    case "daily":
      return addDays(date, r.interval);
    case "weekly":
      return addDays(date, 7 * r.interval);
    case "monthly":
      return addMonths(date, r.interval);
    case "yearly":
      return addMonths(date, 12 * r.interval);
  }
}

/**
 * Expand an item's occurrences within [start, end]. Items without a
 * recurrence contribute their due date when it falls in range. Bounded to
 * avoid runaway loops.
 */
export function occurrencesInRange(item: Item, start: Date, end: Date): Occurrence[] {
  if (!item.due_at) return [];
  const base = new Date(item.due_at);
  const r = parseRecurrence(item.recurrence);
  const out: Occurrence[] = [];

  if (!r) {
    if (base >= start && base <= end) out.push({ item, at: base });
    return out;
  }

  let cur = new Date(base);
  let guard = 0;
  while (cur < start && guard++ < 400) cur = advance(cur, r);
  while (cur <= end && guard++ < 800) {
    if (matches(cur, r)) out.push({ item, at: new Date(cur) });
    cur = advance(cur, r);
  }
  return out;
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
