import { flip } from '../fp/common.js';
import { strCompareAlphanumeric } from '../str/util.js';

export const arrayConcat =
  <T>(left: readonly T[]) =>
  (right: readonly T[]) => [...left, ...right];

export const arrayEach =
  <T, R>(fnEach: (ii: T, index: number, all: readonly T[]) => R) =>
  (val: readonly T[]) => {
    val.forEach(fnEach);
  };
export const arrayForEach = flip(arrayEach);

export const arrayEvery =
  <T>(fnEvery: (ii: T, index: number, all: readonly T[]) => boolean) =>
  (val: readonly T[]) =>
    val.length > 0 && val.every(fnEvery);
export const arrayForEvery = flip(arrayEvery);

export const arrayFind =
  <T>(fnFind: (ii: T, index: number, all: readonly T[]) => boolean) =>
  (val: readonly T[]) =>
    val.find(fnFind);
export const arrayForFind = flip(arrayFind);

/** flattens 1 level */
export const arrayFlat = <T>(val: readonly T[][]) => val.flat();

export const arrayFilter =
  <T>(fnFilter: (ii: T, index: number, all: readonly T[]) => boolean) =>
  (val: readonly T[]) =>
    val.filter(fnFilter);
export const arrayForFilter = flip(arrayFilter);

export const arrayIncludes =
  <T>(search: T) =>
  (val: readonly T[]) =>
    val.includes(search);
export const arrayForInclude = flip(arrayIncludes);

export const arrayJoin =
  (separator: string) =>
  <T>(val: readonly T[]) =>
    val.join(separator);
export const arrayForJoin = flip(arrayJoin);

export const arrayMap =
  <T, R>(fnMap: (ii: T, index: number, all: readonly T[]) => R) =>
  (val: readonly T[]) =>
    val.map(fnMap);
export const arrayForMap = flip(arrayMap);

/** adds a value at the end of the array */
export const arrayPush =
  <T>(value: T) =>
  (val: readonly T[]) => [...val, value];
export const arrayForPush = flip(arrayPush);

/**
 * `init` is a factory function for starting accumulator value
 * (is a function to prevent by-reference problems)
 **/
export const arrayReduce =
  <R>(init: () => R) =>
  <T>(fnReduce: (acc: R, ii: T, index: number, all: readonly T[]) => R) =>
  (val: readonly T[]) =>
    val.reduce(fnReduce, init());

/** removes value from array if it exists */
export const arrayRemove =
  <T>(value: T) =>
  (val: readonly T[]) =>
    val.includes(value) ? val.filter((ii) => ii !== value) : (val as T[]);
export const arrayForRemove = flip(arrayRemove);

export const arrayReverse = <T>(value: readonly T[]) => [...value].reverse();

export const arraySliceTo =
  (sliceTo: number) =>
  <T>(val: readonly T[]) =>
    val.slice(0, sliceTo);
export const arrayForSliceTo = flip(arraySliceTo);

export const arraySome =
  <T>(fnSome: (ii: T, index: number, all: readonly T[]) => boolean) =>
  (val: readonly T[]) =>
    val.some(fnSome);
export const arrayForSome = flip(arraySome);

export const arraySort =
  <T>(fnCompare?: (aa: T, bb: T) => number) =>
  (val: readonly T[]) =>
    [...val].sort(fnCompare);
export const arrayForSort = flip(arraySort);

export const arrayFilterNotEmpty = <T>(items: readonly (T | undefined | null | '')[]) =>
  arrayFilter<T | undefined | null | ''>((ii) => ii !== undefined && ii !== null && ii !== '')(items) as T[];

/** Extracts `key` of every object in array and reduces to distinct array. */
export const arrayExtractDistinctValuesOfKey = <T, K extends keyof T>(key: K) =>
  arrayReduce<T[K][]>(() => [])((acc, ii: T) => (acc.includes(ii[key]) ? acc : [...acc, ii[key]]));

/** Removes duplicates. */
export const arrayUnique = <T>(items: readonly T[]) => Array.from(new Set(items));

/** Sorts array by keys (e.g. by `surname`, `name`), alphanumeric. */
export const arraySortByKey =
  <T>(...keys: readonly (keyof T)[]) =>
  (vals: readonly T[]) =>
    !vals.length
      ? vals
      : [...vals].sort((aa, bb) =>
          keys.reduce((acc, key) => (!acc ? strCompareAlphanumeric('' + aa?.[key], '' + bb?.[key]) : acc), 0),
        );

/** @returns self if already array else wraps in an array */
export const arrayWrap = <T>(value: T | T[]) => (Array.isArray(value) ? value : [value]);
