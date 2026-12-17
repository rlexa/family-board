import { arrayMap } from '../array/index.js';
import { compose, max, min } from '../fp/index.js';
import { asTimeValue } from './ms.js';
import { asDateNonNull } from './parse.js';

const clampComparator = (val: number) => (val < 0 ? -1 : val > 0 ? 1 : 0);

/** @returns `left - right` clamped to `-1|0|+1` */
export const dateCompare = (left: Parameters<typeof asTimeValue>[0]) => (right: Parameters<typeof asTimeValue>[0]) =>
  clampComparator(asTimeValue(left) - asTimeValue(right));

export const dateEqual = (left: Parameters<typeof asTimeValue>[0]) => (right: Parameters<typeof asTimeValue>[0]) =>
  left === right || asTimeValue(left) === asTimeValue(right);

export const dateMax = compose(asDateNonNull, max, arrayMap(asTimeValue));
export const dateMin = compose(asDateNonNull, min, arrayMap(asTimeValue));
