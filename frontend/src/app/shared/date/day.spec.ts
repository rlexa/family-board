import { Weekday, msDay } from './const.js';
import {
  dateIsLocalIsoWeekWorkDay,
  dateIsUtcIsoWeekWorkDay,
  dateToLocalIsoWeekday,
  dateToUtcIsoWeekday,
  isLocalIsoWeekWorkDay,
  isUtcWeekWorkDay,
} from './day.js';
import { asDate } from './parse.js';

describe(`date day`, () => {
  describe(`dateTo...Weekday`, () => {
    describe(`dateToIsoWeekday`, () => {
      it('resolves Monday as 1', () => expect(dateToLocalIsoWeekday(asDate('2025-06-30'))).toBe(1));
      it('resolves Sunday as 7', () => expect(dateToLocalIsoWeekday(asDate('2025-06-29'))).toBe(7));
    });

    describe(`dateToUtcIsoWeekday`, () => {
      it('resolves Monday as 1', () => expect(dateToUtcIsoWeekday(asDate('2025-06-30T14:00:00.000Z'))).toBe(1));
      it('resolves Sunday as 7', () => expect(dateToUtcIsoWeekday(asDate('2025-06-29T14:00:00.000Z'))).toBe(7));
    });
  });

  describe(`isLocalIsoWeekWorkDay`, () => {
    it('friday work day', () => expect(isLocalIsoWeekWorkDay('2025-07-04')).toBe(true));
    it('saturday not work day', () => expect(isLocalIsoWeekWorkDay('2025-07-05')).toBe(false));
    it('sunday not work day', () => expect(isLocalIsoWeekWorkDay('2025-07-06')).toBe(false));
    it('monday work day', () => expect(isLocalIsoWeekWorkDay('2025-07-07')).toBe(true));
  });

  describe(`dateIsIsoWeekWorkDay`, () => {
    it('local sunday is not an ISO work day', () =>
      expect(dateIsLocalIsoWeekWorkDay(asDate('2025-07-06'))).toBe(false));
    it('utc sunday is not an ISO work day', () =>
      expect(dateIsUtcIsoWeekWorkDay(asDate('2025-07-06T00:00:00.000Z'))).toBe(false));
  });

  describe(`isUtcWeekWorkDay`, () => {
    it(`saturday and sunday are non-work days, all other days work days`, () =>
      expect(
        Array.from({ length: 7 }, (_, ii) => new Date(ii * msDay)).every(
          (date) =>
            isUtcWeekWorkDay(date) === (date.getUTCDay() !== Weekday.Saturday && date.getUTCDay() !== Weekday.Sunday),
        ),
      ).toBeTruthy());
  });
});
