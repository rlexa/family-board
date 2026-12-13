import { InjectionToken } from '@angular/core';
import { distinctUntilChanged, interval, map, Observable, shareReplay, startWith } from 'rxjs';

const msInterval = 1000;

const nowMs = () => Math.floor(Date.now() / msInterval) * msInterval;

/** Current time as ms, truncated to second precision. */
export const DiTime = new InjectionToken<Observable<number>>('Current time.', {
  providedIn: 'root',
  factory: () =>
    interval(msInterval).pipe(
      startWith(nowMs()),
      map(nowMs),
      distinctUntilChanged(),
      shareReplay({ refCount: true, bufferSize: 1 }),
    ),
});
