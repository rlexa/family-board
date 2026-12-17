import { jsonEqual } from '../common.js';
import { FbStateSubject } from './state-subject.js';

describe(`FbStateSubject`, () => {
  test(`provides constructed value`, () => expect(new FbStateSubject(123).value).toBe(123));

  test(`changes value only if incoming value is not same`, () => {
    const vals: unknown[] = [];
    const init = { a: 12 };
    const sbj = new FbStateSubject(init);
    sbj.subscribe((ii) => vals.push(ii));
    sbj.next(init);
    sbj.next({ a: 12 });
    sbj.next({ a: 13 });
    sbj.complete();
    expect(vals).toStrictEqual([{ a: 12 }, { a: 12 }, { a: 13 }]);
  });

  test(`changes value only if incoming value is not json equal`, () => {
    const vals: unknown[] = [];
    const init = { a: 12 };
    const sbj = new FbStateSubject(init, { equal: jsonEqual });
    sbj.subscribe((ii) => vals.push(ii));
    sbj.next(init);
    sbj.next({ a: 12 });
    sbj.next({ a: 13 });
    sbj.complete();
    expect(vals).toStrictEqual([{ a: 12 }, { a: 13 }]);
  });
});
