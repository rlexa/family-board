import { Observable, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  map,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs/operators';
import { jsonEqual, someValue } from '../common.js';
import { combineLatestInObject } from './combine-latest-in-object.js';

export interface StableBusyErrorBody<T> {
  busy: boolean;
  error?: unknown;
  body?: T;
}

export const stableBusy = <T>(): StableBusyErrorBody<T> => ({ busy: true });
export const stableError = <T>(error: unknown): StableBusyErrorBody<T> => ({ busy: false, error });
export const stableBody = <T>(body: T): StableBusyErrorBody<T> => ({ busy: false, body });

/** Start busy, do not complete on error. */
export const stableRequest = <T>(request$: Observable<T>) =>
  request$.pipe(
    map(stableBody),
    catchError((err: unknown) => of(stableError<T>(err))),
    startWith(stableBusy<T>()),
  );

/**
 * @example
 * ```typescript
 * const trigger$ = new Subject<void>();
 *
 * const dataStream$ = stableStream({ trigger$, apiCall: () => apiService.getData() });
 * ```
 */
export function stableStream<T>(cfg: { trigger$: Observable<unknown>; apiCall: () => Observable<T> }) {
  return cfg.trigger$.pipe(
    startWith(someValue),
    debounceTime(0),
    switchMap(() => stableRequest(cfg.apiCall())),
    shareReplay({ refCount: true, bufferSize: 1 }),
  );
}

/**
 * `query$` must emit at least once on subscribe (e.g. a `BehaviorSubject`);
 * a lazy or cold `query$` leaves the stream silent forever.
 *
 * @example
 * ```typescript
 * const trigger$ = new Subject<void>();
 * const fromDate$ = new BehaviorSubject<string | null>(null);
 * const toDate$ = new BehaviorSubject<string | null>(null);
 *
 * stableQueriedStream({
 *   trigger$,
 *   query$: combineLatestInObject({ fromDate: fromDate$, toDate: toDate$ }),
 *   apiCall: ({ fromDate, toDate }) => apiService.getData({ fromDate, toDate }),
 * })
 * ```
 */
export function stableQueriedStream<Q, T>(cfg: {
  trigger$: Observable<unknown>;
  query$: Observable<Q>;
  apiCall: (query: Q) => Observable<T>;
}) {
  return combineLatestInObject({
    trigger: cfg.trigger$.pipe(startWith(someValue)),
    query: cfg.query$,
  }).pipe(
    debounceTime(0),
    switchMap(({ query }) => stableRequest(cfg.apiCall(query))),
    shareReplay({ refCount: true, bufferSize: 1 }),
  );
}

/** Unstabilizes wrapped stream (i.e. ignores `busy` and throws `error` or returns `body ?? coalesceBodyTo`) */
export function stableUnwrap<T>(wrapped$: Observable<StableBusyErrorBody<T>>, coalesceBodyTo: T) {
  return wrapped$.pipe(
    filter((v) => !v.busy),
    map((v) => {
      if ('error' in v) {
        throw v.error;
      }
      return v.body ?? coalesceBodyTo;
    }),
  );
}

/** Returns `body ?? null` (ignores busy state, fires only on JSON change, fans out) */
export function stableLastBody<T>(from$: Observable<StableBusyErrorBody<T>>) {
  return from$.pipe(
    filter((data) => !data.busy),
    map((data) => data.body ?? null),
    distinctUntilChanged(jsonEqual),
    shareReplay({ refCount: true, bufferSize: 1 }),
  );
}
