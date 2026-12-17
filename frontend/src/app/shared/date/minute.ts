import { compose } from '../fp/compose.js';
import { strPadLeftWithZero2 } from '../str/util.js';
import { asDateNonNull } from './parse.js';

export const dateToLocalMinutes = (val: Date) => val.getMinutes();
/** 00:05: `"05"` */
export const dateToLocalMinutesString = compose(strPadLeftWithZero2, dateToLocalMinutes);
/** 00:05: `"05"` */
export const asLocalMinutesString = compose(dateToLocalMinutesString, asDateNonNull);

export const dateToUtcMinutes = (val: Date) => val.getUTCMinutes();
/** 00:05: `"05"` */
export const dateToUtcMinutesString = compose(strPadLeftWithZero2, dateToUtcMinutes);
/** 00:05: `"05"` */
export const asUtcMinutesString = compose(dateToUtcMinutesString, asDateNonNull);
