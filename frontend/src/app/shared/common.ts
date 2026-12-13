/**
 * Keys of `T` whose type is exactly `V` (bidirectional extends).
 * e.g. `KeysOfType<Required<Dto>, number | null>` selects fields typed exactly `number | null`.
 */
export type KeysOfType<T, V> = {
  [K in keyof T]: T[K] extends V ? (V extends T[K] ? K : never) : never;
}[keyof T];

/** Use where any value will do. */
export const someValue = Symbol('Value does not matter');

/**
 * Reverse lookup: the key whose value strictly equals `value`.
 * Caveats: Object.entries yields string keys (numeric keys come back as strings),
 * symbol keys are skipped, duplicate values return the first key in insertion order.
 */
export const keyForValue = <K extends string | number | symbol, V>(obj: Partial<Record<K, V>>) => {
  const entries = Object.entries(obj) as [K, V][];
  return (value: V) => entries.find(([, val]) => val === value)?.[0];
};

export function isNullUndefined<T>(val: T | null | undefined): val is null | undefined {
  return !notNullUndefined(val);
}

export function jsonCopy<T>(value: T) {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Equality via JSON serialization. Caveats:
 * - Key order matters: {a:1,b:2} and {b:2,a:1} are NOT equal.
 * - `undefined` properties are dropped: {a: undefined} equals {}.
 * - NaN/Infinity stringify to null, so NaN equals null.
 * - Dates survive as ISO strings; class prototypes are lost.
 */
export function jsonEqual<T>(aa: T, bb: T) {
  return aa === bb || JSON.stringify(aa) === JSON.stringify(bb);
}

export function notNullUndefined<T>(val: T | null | undefined): val is NonNullable<T> {
  return null !== val && val !== undefined;
}
