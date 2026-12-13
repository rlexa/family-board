import { Subject } from 'rxjs';
import { combineLatestInObject } from './combine-latest-in-object.js';

describe('combine-latest-in-object', () => {
  it(`combines`, () => {
    const fn = vi.fn();
    const sourceA$ = new Subject<any>();
    const sourceB$ = new Subject<any>();
    const sub = combineLatestInObject({ sourceA: sourceA$, sourceB: sourceB$ }).subscribe(fn);

    expect(fn).toHaveBeenCalledTimes(0);

    sourceA$.next(1);
    expect(fn).toHaveBeenCalledTimes(0);

    sourceB$.next(2);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenNthCalledWith(1, { sourceA: 1, sourceB: 2 });

    sourceA$.next(3);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenNthCalledWith(2, { sourceA: 3, sourceB: 2 });

    sub.unsubscribe();

    sourceA$.next(4);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('emits an empty object and completes for an empty source', () => {
    const fn = vi.fn();
    const complete = vi.fn();
    const sub = combineLatestInObject({}).subscribe({ next: fn, complete });

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenNthCalledWith(1, {});
    expect(complete).toHaveBeenCalledTimes(1);
    expect(sub.closed).toBe(true);
  });

  it('completes only when all sources complete', () => {
    const sourceA$ = new Subject<number>();
    const sourceB$ = new Subject<number>();
    const fn = vi.fn();
    const complete = vi.fn();
    const sub = combineLatestInObject({ sourceA: sourceA$, sourceB: sourceB$ }).subscribe({
      next: fn,
      complete,
    });

    sourceA$.next(1);
    sourceB$.next(2);
    expect(fn).toHaveBeenCalledTimes(1);

    sourceA$.complete();
    expect(complete).toHaveBeenCalledTimes(0);

    sourceB$.complete();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(sub.closed).toBe(true);
  });

  it('propagates errors from sources', () => {
    const sourceA$ = new Subject<number>();
    const sourceB$ = new Subject<number>();
    const fn = vi.fn();
    const onError = vi.fn();
    combineLatestInObject({ sourceA: sourceA$, sourceB: sourceB$ }).subscribe({
      next: fn,
      error: onError,
    });

    sourceA$.next(1);
    sourceB$.next(2);

    const boom = new Error('boom');
    sourceA$.error(boom);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(boom);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
