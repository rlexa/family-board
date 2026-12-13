import { DOCUMENT, inject, InjectionToken } from '@angular/core';
import { debounceTime, distinctUntilChanged, fromEvent, map, merge, Observable, shareReplay, startWith } from 'rxjs';

const idleMs = 3 * 60_000; // no touch for 3 minutes → slideshow

/** True while the display has seen no touch or key for idleMs. */
export const DiIsIdle = new InjectionToken<Observable<boolean>>('Idle state.', {
  providedIn: 'root',
  factory: () => {
    const doc = inject(DOCUMENT);

    const events$ = merge(fromEvent(doc, 'pointerdown'), fromEvent(doc, 'keydown'));
    return merge(
      events$.pipe(map(() => false)),
      events$.pipe(
        startWith(0),
        debounceTime(idleMs),
        map(() => true),
      ),
    ).pipe(startWith(false), distinctUntilChanged(), shareReplay({ refCount: true, bufferSize: 1 }));
  },
});
