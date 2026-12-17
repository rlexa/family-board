import { inject, InjectionToken } from '@angular/core';
import { distinctUntilChanged, map, Observable, shareReplay } from 'rxjs';
import { asDateNonNull, dateToLocalHours } from '../shared/date/index.js';
import { compose } from '../shared/fp/index.js';
import { DiTime } from './time.di.js';

const nightStart = 22; // 22:00
const nightEnd = 7; // 07:00

const asLocalHours = compose(dateToLocalHours, asDateNonNull);

function isNightWindow(ms: number) {
  const hour = asLocalHours(ms);
  return nightStart > nightEnd ? hour >= nightStart || hour < nightEnd : hour >= nightStart && hour < nightEnd;
}

/** Whether local time is currently inside the night window. */
export const DiIsNightTime = new InjectionToken<Observable<boolean>>('Night window.', {
  providedIn: 'root',
  factory: () => {
    const time$ = inject(DiTime);

    return time$.pipe(map(isNightWindow), distinctUntilChanged(), shareReplay({ refCount: true, bufferSize: 1 }));
  },
});
