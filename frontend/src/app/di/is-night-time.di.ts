import { inject, InjectionToken } from '@angular/core';
import { distinctUntilChanged, map, Observable, shareReplay } from 'rxjs';
import { DiTime } from './time.di.js';

const nightStart = 22; // 22:00
const nightEnd = 7; // 07:00

function isNightWindow(ms: number): boolean {
  const hour = new Date(ms).getHours();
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
