import { InjectionToken } from '@angular/core';
import { distinctUntilChanged, interval, map, Observable, shareReplay, startWith } from 'rxjs';
import { msSecond } from '../shared/date/index.js';
import { compose, div, flip, floor, mult } from '../shared/fp/index.js';

const truncateToSecond = compose(mult(msSecond), floor, flip(div)(msSecond));
const nowMs = () => truncateToSecond(Date.now());

/** Current time as ms, truncated to second precision. */
export const DiTime = new InjectionToken<Observable<number>>('Current time.', {
  providedIn: 'root',
  factory: () =>
    interval(msSecond).pipe(
      startWith(nowMs()),
      map(nowMs),
      distinctUntilChanged(),
      shareReplay({ refCount: true, bufferSize: 1 }),
    ),
});
