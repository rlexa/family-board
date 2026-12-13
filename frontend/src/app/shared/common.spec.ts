import { isNullUndefined, jsonCopy, jsonEqual, keyForValue, notNullUndefined, type KeysOfType } from './common.js';

describe('common', () => {
  describe('notNullUndefined', () => {
    it('rejects null and undefined', () => {
      expect(notNullUndefined(null)).toBe(false);
      expect(notNullUndefined(undefined)).toBe(false);
    });

    it('accepts falsy but defined values', () => {
      expect(notNullUndefined(0)).toBe(true);
      expect(notNullUndefined('')).toBe(true);
      expect(notNullUndefined(false)).toBe(true);
    });

    it('narrows out null and undefined', () => {
      const val: string | null = 'x';
      if (notNullUndefined(val)) {
        const narrowed: string = val;
        expect(narrowed).toBe('x');
      }
    });
  });

  describe('isNullUndefined', () => {
    it('is true only for null and undefined', () => {
      expect(isNullUndefined(null)).toBe(true);
      expect(isNullUndefined(undefined)).toBe(true);
      expect(isNullUndefined(0)).toBe(false);
      expect(isNullUndefined('')).toBe(false);
      expect(isNullUndefined(false)).toBe(false);
    });

    it('narrows to nullish', () => {
      const val: string | null = null;
      if (isNullUndefined(val)) {
        const narrowed: null = val;
        expect(narrowed).toBeNull();
      }
    });
  });

  describe('jsonEqual', () => {
    it('matches primitives and identical references', () => {
      expect(jsonEqual(1, 1)).toBe(true);
      const obj = { a: 1 };
      expect(jsonEqual(obj, obj)).toBe(true);
    });

    it('matches structurally equal objects and arrays', () => {
      expect(jsonEqual({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true);
      expect(jsonEqual([1, 2], [1, 2])).toBe(true);
    });

    it('is key-order sensitive', () => {
      expect(jsonEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false);
    });

    it('drops undefined properties', () => {
      expect(jsonEqual({ a: undefined }, {})).toBe(true);
    });

    it('treats NaN as null', () => {
      expect(jsonEqual(NaN, null)).toBe(true);
    });

    it('compares dates by their ISO string', () => {
      expect(jsonEqual(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'))).toBe(true);
      expect(jsonEqual(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T00:00:00Z'))).toBe(false);
    });

    it('distinguishes arrays from objects', () => {
      expect(jsonEqual([1, 2], { 0: 1, 1: 2 })).toBe(false);
    });
  });

  describe('jsonCopy', () => {
    it('deep-copies nested data', () => {
      const src = { a: { b: 1 } };
      const copy = jsonCopy(src);
      copy.a.b = 2;
      expect(src.a.b).toBe(1);
    });

    it('stringifies dates', () => {
      const copied = jsonCopy(new Date('2026-01-01T00:00:00Z')) as unknown;
      expect(copied).toBe('2026-01-01T00:00:00.000Z');
    });

    it('drops undefined properties', () => {
      expect(jsonCopy({ a: undefined, b: 1 })).toEqual({ b: 1 });
    });

    it('throws on circular references', () => {
      const cyclic: Record<string, unknown> = {};
      cyclic.self = cyclic;
      expect(() => jsonCopy(cyclic)).toThrow();
    });
  });

  describe('keyForValue', () => {
    it('finds the key for a value', () => {
      expect(keyForValue({ a: 1, b: 2 })(2)).toBe('b');
    });

    it('returns undefined for missing values', () => {
      expect(keyForValue({ a: 1 })(9)).toBeUndefined();
    });

    it('returns the first key for duplicate values', () => {
      expect(keyForValue({ a: 1, b: 1 })(1)).toBe('a');
    });

    it('matches explicit undefined values', () => {
      expect(keyForValue({ a: undefined })(undefined)).toBe('a');
    });

    it('returns numeric keys as strings', () => {
      const key = keyForValue<number, string>({ 1: 'x' })('x') as unknown;
      expect(key).toBe('1');
    });

    it('skips symbol keys', () => {
      const sym = Symbol('s');
      expect(keyForValue<symbol, string>({ [sym]: 'v' })('v')).toBeUndefined();
    });
  });

  describe('KeysOfType', () => {
    it('selects fields whose type is exactly V', () => {
      interface Dto {
        a: number;
        b: number | null;
        c: string;
      }
      const exactNumberNull: KeysOfType<Required<Dto>, number | null> = 'b';
      const exactNumber: KeysOfType<Required<Dto>, number> = 'a';
      expect(exactNumberNull).toBe('b');
      expect(exactNumber).toBe('a');
    });
  });
});
