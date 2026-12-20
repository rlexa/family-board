import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import { asDate } from '../shared/date/parse.js';
import { occurrencesInRange, parseRecurrence, serializeRecurrence } from './recurrence.js';

/** Minimal item — only `due_at`/`recurrence` drive expansion. */
const item = (due_at: string | null, recurrence: string | null): ItemDto => ({
  completed_at: null,
  created_at: '2024-01-01T00:00:00.000Z',
  deleted: 0,
  due_at,
  id: 'item-1',
  notes: '',
  person_id: null,
  priority: 0,
  recurrence,
  title: 't',
  type: 'todo',
  updated_at: '2024-01-01T00:00:00.000Z',
});

describe('recurrence', () => {
  describe('serializeRecurrence / parseRecurrence', () => {
    it('serializes freq with default interval', () => {
      expect(serializeRecurrence('daily')).toBe('{"freq":"daily","interval":1}');
    });

    it('serializes an explicit interval', () => {
      expect(serializeRecurrence('yearly', 2)).toBe('{"freq":"yearly","interval":2}');
    });

    it('returns null for a null freq', () => {
      expect(serializeRecurrence(null)).toBeNull();
    });

    it('parses a serialized rule', () => {
      expect(parseRecurrence('{"freq":"daily","interval":1}')).toStrictEqual({ freq: 'daily', interval: 1 });
    });

    it('returns null for null or malformed input', () => {
      expect(parseRecurrence(null)).toBeNull();
      expect(parseRecurrence('not-json')).toBeNull();
    });
  });

  describe('occurrencesInRange', () => {
    it('expands daily occurrences', () => {
      const out = occurrencesInRange(
        item('2024-01-01T00:00:00', serializeRecurrence('daily')),
        asDate('2024-01-01T00:00:00'),
        asDate('2024-01-03T00:00:00'),
      );
      expect(out.map((occurrence) => occurrence.at)).toStrictEqual([
        asDate('2024-01-01T00:00:00'),
        asDate('2024-01-02T00:00:00'),
        asDate('2024-01-03T00:00:00'),
      ]);
    });

    it('keeps only the matching weekday for weekly', () => {
      const out = occurrencesInRange(
        item('2024-01-01T00:00:00', JSON.stringify({ freq: 'weekly', interval: 1, byDow: 1 })),
        asDate('2024-01-01T00:00:00'),
        asDate('2024-01-15T00:00:00'),
      );
      // 2024-01-01 is a Monday; every occurrence stays on Monday.
      expect(out.map((occurrence) => occurrence.at)).toStrictEqual([
        asDate('2024-01-01T00:00:00'),
        asDate('2024-01-08T00:00:00'),
        asDate('2024-01-15T00:00:00'),
      ]);
    });

    it('keeps only the matching day-of-month for monthly', () => {
      const out = occurrencesInRange(
        item('2024-01-15T00:00:00', JSON.stringify({ freq: 'monthly', interval: 1, byDom: 15 })),
        asDate('2024-01-01T00:00:00'),
        asDate('2024-04-15T00:00:00'),
      );
      expect(out.map((occurrence) => occurrence.at.getDate())).toStrictEqual([15, 15, 15, 15]);
    });

    it('rolls Feb 29 yearly forward to Mar 1 (setMonth rollover, not addYears)', () => {
      const out = occurrencesInRange(
        item('2024-02-29T00:00:00', serializeRecurrence('yearly')),
        asDate('2024-02-29T00:00:00'),
        asDate('2025-03-01T00:00:00'),
      );
      expect(out).toHaveLength(2);
      expect(out[1]?.at).toStrictEqual(asDate('2025-03-01T00:00:00'));
    });

    it('includes a one-off item whose due date is in range', () => {
      const out = occurrencesInRange(
        item('2024-01-01T00:00:00', null),
        asDate('2024-01-01T00:00:00'),
        asDate('2024-01-02T00:00:00'),
      );
      expect(out).toHaveLength(1);
      expect(out[0]?.at).toStrictEqual(asDate('2024-01-01T00:00:00'));
    });

    it('excludes a one-off item whose due date is out of range', () => {
      const out = occurrencesInRange(
        item('2024-01-01T00:00:00', null),
        asDate('2024-01-02T00:00:00'),
        asDate('2024-01-03T00:00:00'),
      );
      expect(out).toHaveLength(0);
    });

    it('returns nothing when due_at is null', () => {
      expect(
        occurrencesInRange(
          item(null, serializeRecurrence('daily')),
          asDate('2024-01-01T00:00:00'),
          asDate('2024-01-03T00:00:00'),
        ),
      ).toHaveLength(0);
    });
  });
});
