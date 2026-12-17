import { dateCompare, dateEqual, dateMax, dateMin } from './compare.js';

describe(`date compare`, () => {
  describe(`dateCompare`, () => {
    it('returns 0 for equal', () => expect(dateCompare('2000-01-01')('2000-01-01')).toBe(0));
    it('returns -1 for before', () => expect(dateCompare('2000-01-01')('2000-01-02')).toBe(-1));
    it('returns 1 for after', () => expect(dateCompare('2000-01-02')('2000-01-01')).toBe(1));
  });

  describe(`dateEqual`, () => {
    it(`equals`, () => expect(dateEqual('2000-01-02')('2000-01-02')).toBe(true));
    it(`equals not`, () => expect(dateEqual('2000-01-02')('2000-01-03')).toBe(false));
  });

  describe(`dateMax`, () => {
    it(`maxs`, () => expect(dateMax([new Date(3), new Date(0), new Date(123)])).toStrictEqual(new Date(123)));
  });

  describe(`dateMin`, () => {
    it(`mins`, () => expect(dateMin([new Date(3), new Date(0), new Date(123)])).toStrictEqual(new Date(0)));
  });
});
