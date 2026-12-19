/**
 * Frozen wall-clock references shared by fixtures and steps.
 *
 * Berlin in December is UTC+1, so local wall-clock times map to UTC by
 * subtracting one hour. The reference day is a Wednesday — "today column"
 * and recurrence windows stay unambiguous.
 */

/** Wednesday 2026-12-16 10:00 Berlin (day view). */
export const FROZEN_DAY = '2026-12-16T09:00:00.000Z';

/** Wednesday 2026-12-16 22:00 Berlin (night window: 22:00–07:00). */
export const FROZEN_NIGHT = '2026-12-16T21:00:00.000Z';

/**
 * Berlin-local time on a day relative to the reference day → UTC ISO.
 * `dayOffset` 0 = 2026-12-16, 1 = 2026-12-17, …
 */
export function referenceIso(dayOffset: number, hhmm: string): string {
  const [hh, mm] = hhmm.split(':').map(Number);
  // December = UTC+1: local wall-clock minus one hour gives the UTC instant.
  return new Date(Date.UTC(2026, 11, 16 + dayOffset, hh - 1, mm)).toISOString();
}
