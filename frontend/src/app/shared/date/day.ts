import { arrayForInclude } from '../array/util.js';
import { not } from '../fp/common.js';
import { compose } from '../fp/compose.js';
import { strPadLeftWithZero2 } from '../str/util.js';
import { IsoWeekday, Weekday } from './const.js';
import { asDateNonNull } from './parse.js';

/** @returns day of the week, see {@link Weekday} */
export const dateToLocalWeekday = (val: Date) => val.getDay();
/** @returns day of the week, see {@link Weekday} */
export const asLocalWeekday = compose(dateToLocalWeekday, asDateNonNull);

/** @returns day of the week, see {@link Weekday} */
export const dateToUtcWeekday = (val: Date) => val.getUTCDay();
/** @returns day of the week, see {@link Weekday} */
export const asUtcWeekday = compose(dateToUtcWeekday, asDateNonNull);

/** @returns day date e.g. 1st of month: `1` */
export const dateToLocalDayDate = (val: Date) => val.getDate();
/** @returns day date e.g. 1st of month: `1` */
export const asLocalDayDate = compose(dateToLocalDayDate, asDateNonNull);
/** @returns day date string e.g. 1st of month: `"01"` */
export const dateToLocalDayDateString = compose(strPadLeftWithZero2, dateToLocalDayDate);
/** @returns day date string e.g. 1st of month: `"01"` */
export const asLocalDayDateString = compose(dateToLocalDayDateString, asDateNonNull);

/** @returns day date e.g. 1st of month: `1` */
export const dateToUtcDayDate = (val: Date) => val.getUTCDate();
/** @returns day date e.g. 1st of month: `1` */
export const asUtcDayDate = compose(dateToUtcDayDate, asDateNonNull);
/** @returns day date string e.g. 1st of month: `"01"` */
export const dateToUtcDayDateString = compose(strPadLeftWithZero2, dateToUtcDayDate);
/** @returns day date string e.g. 1st of month: `"01"` */
export const asUtcDayDateString = compose(dateToUtcDayDateString, asDateNonNull);

export const isWeekendDay = arrayForInclude([Weekday.Saturday, Weekday.Sunday]);
export const dateIsLocalWeekendDay = compose(isWeekendDay, dateToLocalWeekday);
export const isLocalWeekendDay = compose(dateIsLocalWeekendDay, asDateNonNull);
export const dateIsUtcWeekendDay = compose(isWeekendDay, dateToUtcWeekday);
export const isUtcWeekendDay = compose(dateIsUtcWeekendDay, asDateNonNull);

export const isWeekWorkDay = compose(not, isWeekendDay);
export const dateIsLocalWeekWorkDay = compose(isWeekWorkDay, dateToLocalWeekday);
export const isLocalWeekWorkDay = compose(dateIsLocalWeekWorkDay, asDateNonNull);
export const dateIsUtcWeekWorkDay = compose(isWeekWorkDay, dateToUtcWeekday);
export const isUtcWeekWorkDay = compose(dateIsUtcWeekWorkDay, asDateNonNull);

/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, see {@link dateToLocalWeekday} */
export const dateToLocalIsoWeekday = (val: Date) => (val.getDay() === 0 ? 7 : val.getDay());
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, see {@link asLocalWeekday} */
export const asLocalIsoWeekday = compose(dateToLocalIsoWeekday, asDateNonNull);

/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, see {@link dateToUtcWeekday} */
export const dateToUtcIsoWeekday = (val: Date) => (val.getUTCDay() === 0 ? 7 : val.getUTCDay());
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, see {@link asUtcWeekday} */
export const asUtcIsoWeekday = compose(dateToUtcIsoWeekday, asDateNonNull);

/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link isWeekendDay} */
export const isIsoWeekendDay = arrayForInclude([IsoWeekday.Saturday, IsoWeekday.Sunday]);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link dateIsLocalWeekendDay} */
export const dateIsLocalIsoWeekendDay = compose(isIsoWeekendDay, dateToLocalIsoWeekday);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link isLocalWeekendDay} */
export const isLocalIsoWeekendDay = compose(dateIsLocalIsoWeekendDay, asDateNonNull);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link dateIsUtcWeekendDay} */
export const dateIsUtcIsoWeekendDay = compose(isIsoWeekendDay, dateToUtcIsoWeekday);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link isUtcWeekendDay} */
export const isUtcIsoWeekendDay = compose(dateIsUtcIsoWeekendDay, asDateNonNull);

/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link isWeekWorkDay} */
export const isIsoWeekWorkDay = compose(not, isIsoWeekendDay);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link dateIsLocalWeekWorkDay} */
export const dateIsLocalIsoWeekWorkDay = compose(isIsoWeekWorkDay, dateToLocalIsoWeekday);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link isLocalWeekWorkDay} */
export const isLocalIsoWeekWorkDay = compose(dateIsLocalIsoWeekWorkDay, asDateNonNull);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link dateIsUtcWeekWorkDay} */
export const dateIsUtcIsoWeekWorkDay = compose(isIsoWeekWorkDay, dateToUtcIsoWeekday);
/** Mo-Su: 1-7 **CAUTION** not standard JS `Date.getDay`, for that see {@link isUtcWeekWorkDay} */
export const isUtcIsoWeekWorkDay = compose(dateIsUtcIsoWeekWorkDay, asDateNonNull);
