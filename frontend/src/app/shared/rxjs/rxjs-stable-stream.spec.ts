import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import {
  stableBody,
  stableBusy,
  stableError,
  stableLastBody,
  stableQueriedStream,
  stableRequest,
  stableStream,
  stableUnwrap,
  type StableBusyErrorBody,
} from './rxjs-stable-stream.js';

describe('rxjs-stable-stream', () => {
  describe('factories', () => {
    it('stableBusy carries only busy', () => {
      expect(stableBusy()).toEqual({ busy: true });
      expect('error' in stableBusy()).toBe(false);
      expect('body' in stableBusy()).toBe(false);
    });

    it('stableError always carries the error key, even for undefined', () => {
      expect('error' in stableError(undefined)).toBe(true);
      expect(stableError(null)).toEqual({ busy: false, error: null });
    });

    it('stableBody never carries error', () => {
      expect(stableBody(1)).toEqual({ busy: false, body: 1 });
      expect('error' in stableBody(1)).toBe(false);
    });
  });

  describe('stableRequest', () => {
    it('emits busy first, then body', () => {
      const fn = vi.fn();
      stableRequest(of(1)).subscribe(fn);
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenNthCalledWith(1, stableBusy());
      expect(fn).toHaveBeenNthCalledWith(2, stableBody(1));
    });

    it('maps error to an error body without erroring the stream', () => {
      const fn = vi.fn();
      const onError = vi.fn();
      stableRequest(throwError(() => new Error('boom'))).subscribe(fn, onError);
      expect(onError).not.toHaveBeenCalled();
      expect(fn).toHaveBeenCalledTimes(2);
      const errorBody = fn.mock.calls[1][0] as StableBusyErrorBody<unknown>;
      expect(errorBody.busy).toBe(false);
      expect(errorBody.error).toBeInstanceOf(Error);
      expect((errorBody.error as Error).message).toBe('boom');
    });
  });

  describe('stableStream', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('emits busy, then busy+body per trigger', () => {
      const trigger$ = new Subject<void>();
      const apiCall = vi.fn(() => of('data'));
      const fn = vi.fn();
      stableStream({ trigger$, apiCall }).subscribe(fn);

      vi.advanceTimersByTime(0);
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenNthCalledWith(1, stableBusy());
      expect(fn).toHaveBeenNthCalledWith(2, stableBody('data'));
      expect(apiCall).toHaveBeenCalledTimes(1);

      trigger$.next();
      vi.advanceTimersByTime(0);
      expect(apiCall).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenCalledTimes(4);
    });

    it('re-fires apiCall on repeated identical triggers', () => {
      const trigger$ = new Subject<void>();
      const apiCall = vi.fn(() => of('data'));
      const fn = vi.fn();
      stableStream({ trigger$, apiCall }).subscribe(fn);

      vi.advanceTimersByTime(0);
      trigger$.next();
      vi.advanceTimersByTime(0);
      trigger$.next();
      vi.advanceTimersByTime(0);

      expect(apiCall).toHaveBeenCalledTimes(3);
      expect(fn).toHaveBeenCalledTimes(6);
    });

    it('requests once for concurrent subscribers; re-fires after all unsubscribe', () => {
      const trigger$ = new Subject<void>();
      const apiCall = vi.fn(() => of('data'));
      const stream$ = stableStream({ trigger$, apiCall });

      const fnA = vi.fn();
      const fnB = vi.fn();
      const subA = stream$.subscribe(fnA);
      const subB = stream$.subscribe(fnB);
      vi.advanceTimersByTime(0);
      expect(apiCall).toHaveBeenCalledTimes(1);

      subA.unsubscribe();
      subB.unsubscribe();

      const fnC = vi.fn();
      stream$.subscribe(fnC);
      vi.advanceTimersByTime(0);
      expect(apiCall).toHaveBeenCalledTimes(2);
    });
  });

  describe('stableQueriedStream', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('passes the latest query to apiCall', () => {
      const trigger$ = new Subject<void>();
      const query$ = new BehaviorSubject('q1');
      const apiCall = vi.fn((query: string) => of(`result:${query}`));
      const fn = vi.fn();
      stableQueriedStream({ trigger$, query$, apiCall }).subscribe(fn);

      vi.advanceTimersByTime(0);
      expect(apiCall).toHaveBeenCalledWith('q1');
      expect(fn).toHaveBeenNthCalledWith(2, stableBody('result:q1'));

      query$.next('q2');
      trigger$.next();
      vi.advanceTimersByTime(0);
      expect(apiCall).toHaveBeenLastCalledWith('q2');
      expect(fn).toHaveBeenCalledTimes(4);
    });

    it('stays silent when query$ never emits', () => {
      const trigger$ = new Subject<void>();
      const apiCall = vi.fn(() => of('data'));
      const fn = vi.fn();
      stableQueriedStream({ trigger$, query$: new Subject<string>(), apiCall }).subscribe(fn);

      trigger$.next();
      vi.advanceTimersByTime(0);
      expect(fn).not.toHaveBeenCalled();
      expect(apiCall).not.toHaveBeenCalled();
    });
  });

  describe('stableUnwrap', () => {
    it('filters busy and returns body', () => {
      const fn = vi.fn();
      stableUnwrap(of(stableBody('x')), 'coalesce').subscribe(fn);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(fn).toHaveBeenCalledWith('x');
    });

    it('coalesces a missing body', () => {
      const fn = vi.fn();
      stableUnwrap(of<StableBusyErrorBody<string>>({ busy: false }), 'coalesce').subscribe(fn);
      expect(fn).toHaveBeenCalledWith('coalesce');
    });

    it('preserves falsy but defined bodies', () => {
      const fn = vi.fn();
      stableUnwrap(of(stableBody(0)), 99).subscribe(fn);
      expect(fn).toHaveBeenCalledWith(0);

      const fn2 = vi.fn();
      stableUnwrap(of(stableBody('')), 'coalesce').subscribe(fn2);
      expect(fn2).toHaveBeenCalledWith('');
    });

    it('throws on any error, including falsy ones', () => {
      for (const err of [null, undefined, 0, '', false]) {
        const fn = vi.fn();
        const onError = vi.fn();
        stableUnwrap<unknown>(of(stableError(err)), 'coalesce').subscribe(fn, onError);
        expect(onError).toHaveBeenCalledWith(err);
      }
    });
  });

  describe('stableLastBody', () => {
    it('ignores busy and maps body ?? null', () => {
      const fn = vi.fn();
      stableLastBody(of(stableBody('x'))).subscribe(fn);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(fn).toHaveBeenCalledWith('x');
    });

    it('maps error bodies to null', () => {
      const fn = vi.fn();
      stableLastBody(of(stableError('boom'))).subscribe(fn);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(fn).toHaveBeenCalledWith(null);
    });

    it('fires only on JSON change', () => {
      const fn = vi.fn();
      stableLastBody(of(stableBody('x'), stableBody('x'), stableBody('y'))).subscribe(fn);
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenNthCalledWith(1, 'x');
      expect(fn).toHaveBeenNthCalledWith(2, 'y');
    });

    it('shares one request across subscribers', () => {
      const apiCall = vi.fn(() => of('x'));
      const lastBody$ = stableLastBody(stableRequest(apiCall()));
      const fnA = vi.fn();
      const fnB = vi.fn();

      lastBody$.subscribe(fnA);
      lastBody$.subscribe(fnB);

      expect(apiCall).toHaveBeenCalledTimes(1);
      expect(fnA).toHaveBeenCalledWith('x');
      expect(fnB).toHaveBeenCalledWith('x');
    });
  });
});
