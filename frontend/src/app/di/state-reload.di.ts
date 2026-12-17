import { DOCUMENT, inject, InjectionToken } from '@angular/core';
import {
  distinctUntilChanged,
  filter,
  fromEvent,
  interval,
  map,
  merge,
  Observable,
  scan,
  shareReplay,
  Subject,
  withLatestFrom,
} from 'rxjs';
import { DiServerEvents } from './server-events.di.js';

const safetyNetMs = 10 * 60_000; // refresh at most every ~10 minutes while SSE is down

/** Pushable extra reload trigger (e.g. after a successful sync drain). */
export const DiStateReloadTrigger = new InjectionToken<Subject<void>>('State reload trigger.', {
  providedIn: 'root',
  factory: () => new Subject<void>(),
});

/**
 * When to refetch `/api/state`: SSE `changed` pings, app focus, visibility
 * changes, pushed triggers, and a ~10-minute safety net while SSE is down —
 * insurance against silent connection death (a kiosk never regains focus).
 */
export const DiStateReload = new InjectionToken<Observable<unknown>>('State reload triggers.', {
  providedIn: 'root',
  factory: () => {
    const events$ = inject(DiServerEvents);
    const doc = inject(DOCUMENT);

    // Connection health: true while down, false while up; `'changed'` keeps state.
    const down$ = events$.pipe(
      scan((down, event) => (event === 'down' ? true : event === 'up' ? false : down), false),
      distinctUntilChanged(),
      shareReplay({ refCount: true, bufferSize: 1 }),
    );

    return merge(
      events$.pipe(filter((event) => event === 'changed')),
      fromEvent(window, 'focus'),
      fromEvent(doc, 'visibilitychange').pipe(filter(() => doc.visibilityState === 'visible')),
      inject(DiStateReloadTrigger),
      interval(safetyNetMs).pipe(
        withLatestFrom(down$),
        map(([, down]) => down),
        filter(Boolean),
      ),
    );
  },
});
