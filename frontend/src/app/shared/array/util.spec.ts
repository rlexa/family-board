import {
  arrayConcat,
  arrayEach,
  arrayEvery,
  arrayExtractDistinctValuesOfKey,
  arrayFilter,
  arrayFilterNotEmpty,
  arrayFind,
  arrayFlat,
  arrayForPush,
  arrayForSliceTo,
  arrayIncludes,
  arrayJoin,
  arrayMap,
  arrayPush,
  arrayReduce,
  arrayRemove,
  arrayReverse,
  arraySliceTo,
  arraySome,
  arraySort,
  arraySortByKey,
  arrayUnique,
  arrayWrap,
} from './util.js';

describe(`array-util`, () => {
  describe(`arrayConcat`, () => {
    it(`concats`, () => expect(arrayConcat([1, 2])([3, 4])).toStrictEqual([1, 2, 3, 4]));
  });

  describe(`arrayEach`, () => {
    it(`maps`, () => {
      let result = '';
      arrayEach((ii: string, index, all) => (result += `#${ii} - ${index} - ${all.length}`))(['a', 'b']);
      expect(result).toBe('#a - 0 - 2#b - 1 - 2');
    });
  });

  describe(`arrayEvery`, () => {
    it(`everys when all true`, () => expect(arrayEvery((ii) => ii === 'a' || ii === 'b')(['a', 'b'])).toBe(true));
    it(`everys when some true`, () => expect(arrayEvery((ii) => ii === 'a')(['a', 'b'])).toBe(false));
    it(`everys when all false`, () => expect(arrayEvery((ii) => ii === 'x')(['a', 'b'])).toBe(false));
    it(`returns false on empty`, () => expect(arrayEvery((ii) => ii === 'x')([])).toBe(false));
  });

  describe(`arrayExtractDistinctValuesOfKey`, () => {
    interface Test {
      key: number;
    }

    it(`filters`, () =>
      expect(arrayExtractDistinctValuesOfKey<Test, 'key'>('key')([{ key: 1 }, { key: 2 }, { key: 1 }])).toStrictEqual([
        1, 2,
      ]));
  });

  describe(`arrayFind`, () => {
    it(`finds`, () => expect(arrayFind<number>((ii) => ii > 2)([1, 2, 3, 4])).toBe(3));
  });

  describe(`arrayFlat`, () => {
    it(`flattens with depth`, () => expect(arrayFlat([[1], [2]])).toStrictEqual([1, 2]));
  });

  describe(`arrayFilter`, () => {
    it(`filters`, () => expect(arrayFilter<number>((ii) => ii < 3)([1, 2, 3, 4])).toStrictEqual([1, 2]));
  });

  describe(`arrayFilterNotEmpty`, () => {
    it(`filters`, () => expect(arrayFilterNotEmpty([1, undefined, 2, null, 3, ''])).toStrictEqual([1, 2, 3]));
  });

  describe(`arrayIncludes`, () => {
    it(`includes`, () => expect(arrayIncludes('#')(['a', 'b', '#'])).toBe(true));
    it(`includes not`, () => expect(arrayIncludes('#')(['a', 'b'])).toBe(false));
  });

  describe(`arrayJoin`, () => {
    it(`joins`, () => expect(arrayJoin('#')(['a', 'b'])).toBe('a#b'));
  });

  describe(`arrayMap`, () => {
    it(`maps`, () =>
      expect(arrayMap((ii: string, index, all) => `${ii} - ${index} - ${all.length}`)(['a', 'b'])).toStrictEqual([
        'a - 0 - 2',
        'b - 1 - 2',
      ]));
  });

  describe(`arrayPush, arrayForPush`, () => {
    it(`pushes`, () => expect(arrayPush(3)([1, 2])).toStrictEqual([1, 2, 3]));
    it(`pushes flipped`, () => expect(arrayForPush([1, 2])(3)).toStrictEqual([1, 2, 3]));
  });

  describe(`arrayReduce`, () => {
    it(`reduces`, () =>
      expect(
        arrayReduce(() => ':')((acc, ii: string, index, all) => acc + `#${ii} - ${index} - ${all.length}`)(['a', 'b']),
      ).toBe(':#a - 0 - 2#b - 1 - 2'));

    it(`reduces into a not-reused object`, () => {
      const partial = arrayReduce(() => ({}));
      const result1 = partial<string>((acc, ii, index) => Object.assign(acc, { [ii]: index }))(['a', 'b']);
      const result2 = partial<string>((acc, ii, index) => Object.assign(acc, { [ii]: index + 2 }))(['c', 'd']);
      expect(result1).toStrictEqual({ a: 0, b: 1 });
      expect(result2).toStrictEqual({ c: 2, d: 3 });
      expect(result1).not.toBe(result2);
    });
  });

  describe(`arrayRemove`, () => {
    it(`removes`, () => expect(arrayRemove(2)([1, 2, 3])).toStrictEqual([1, 3]));

    it(`ignores if doesn't exist`, () => {
      const arr = [1, 2, 3];
      expect(arrayRemove(4)(arr)).toBe(arr);
    });
  });

  describe(`arrayReverse`, () => {
    it(`reverses`, () => {
      const arr = [1, 2, 3];
      const rev = arrayReverse(arr);
      expect(rev).toStrictEqual([3, 2, 1]);
      expect(rev).not.toBe(arr);
    });
  });

  describe(`arraySliceTo`, () => {
    it(`slices to`, () => expect(arraySliceTo(2)([1, 2, 3, 4])).toStrictEqual([1, 2]));
    it(`for-slices to`, () => expect(arrayForSliceTo([1, 2, 3, 4])(2)).toStrictEqual([1, 2]));
  });

  describe(`arraySome`, () => {
    it(`somes when all true`, () => expect(arraySome((ii) => ii === 'a' || ii === 'b')(['a', 'b'])).toBe(true));
    it(`somes when some true`, () => expect(arraySome((ii) => ii === 'a')(['a', 'b'])).toBe(true));
    it(`somes when all false`, () => expect(arraySome((ii) => ii === 'x')(['a', 'b'])).toBe(false));
    it(`returns false on empty`, () => expect(arraySome((ii) => ii === 'x')([])).toBe(false));
  });

  describe(`arraySort`, () => {
    it(`sorts with fn`, () =>
      expect(arraySort((aa: string, bb: string) => aa.localeCompare(bb))(['b', 'a'])).toStrictEqual(['a', 'b']));
    it(`sorts with auto-fn`, () => expect(arraySort()([2, 1])).toStrictEqual([1, 2]));
  });

  describe(`arraySortByKey`, () => {
    it('transforms list with labels', () =>
      expect(arraySortByKey<{ key: string }>('key')([{ key: 'b' }, { key: 'a' }])).toStrictEqual([
        { key: 'a' },
        { key: 'b' },
      ]));

    it('transforms list with numbers', () =>
      expect(arraySortByKey<{ key: number }>('key')([{ key: 10 }, { key: 1 }])).toStrictEqual([
        { key: 1 },
        { key: 10 },
      ]));

    it('transforms list with multiple', () =>
      expect(
        arraySortByKey<{ first: string; last: string }>(
          'first',
          'last',
        )([
          { first: 'b', last: 'c' },
          { first: 'a', last: 'b' },
          { first: 'a', last: 'a' },
        ]),
      ).toStrictEqual([
        { first: 'a', last: 'a' },
        { first: 'a', last: 'b' },
        { first: 'b', last: 'c' },
      ]));
  });

  describe(`arrayUnique`, () => {
    it(`uniques`, () => expect(arrayUnique([1, 2, 1, 3, 2])).toStrictEqual([1, 2, 3]));
  });

  describe('arrayWrap', () => {
    it('returns self if array', () => {
      const arr = [1];
      expect(arrayWrap(arr)).toBe(arr);
    });

    it('returns wrapped if not array', () => expect(arrayWrap(1)).toStrictEqual([1]));
  });
});
