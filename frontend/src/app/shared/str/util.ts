import { isNullUndefined } from '../common.js';
import { coalesce, compose, flip } from '../fp/index.js';

/** stringifies  */
export const str = (val: unknown) => (isNullUndefined(val) ? null : typeof val === 'string' ? val : String(val));
export const strNonNull = compose(coalesce(''), str);

export function strCompare(aa: string, bb: string): number;
export function strCompare(aa: string | null | undefined, bb: string | null | undefined) {
  return (aa ?? '').localeCompare(bb ?? '');
}

export function strCompareAlphanumeric(aa: string, bb: string): number;
export function strCompareAlphanumeric(aa: string | null | undefined, bb: string | null | undefined) {
  return (aa ?? '').localeCompare(bb ?? '', 'en-US', { numeric: true });
}

export const strIncludes = (token: string) => (text: string) => text.includes(token);
export const strForIncludes = flip(strIncludes);

export const strPadLeft = (padWith: string) => (max: number) => (val: unknown) =>
  strNonNull(val).padStart(max, padWith);
export const strPadLeftWithZero = strPadLeft('0');
export const strPadLeftWithZero2 = strPadLeftWithZero(2);
export const strPadLeftWithZero3 = strPadLeftWithZero(3);
export const strPadLeftWithZero4 = strPadLeftWithZero(4);

export const strSplit = (separator: string) => (val: string) => val.split(separator);
export const strForSplit = flip(strSplit);

export const strLower = (val: string) => val.toLowerCase();
export const strUpper = (val: string) => val.toUpperCase();
export const strLowerLocale = (val: string) => val.toLocaleLowerCase();
export const strUpperLocale = (val: string) => val.toLocaleUpperCase();

export const strEllipsisLen = (len: number) => (text: string | null | undefined) =>
  text && text.length > len ? text.slice(0, len) + '...' : text;

export const strTrim = (val: string) => val.trim();

export const strRepeatTokenTimes = (token: string) => (times: number) => new Array(times + 1).join(token);
