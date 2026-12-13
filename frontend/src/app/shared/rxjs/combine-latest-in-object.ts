import { combineLatest, map, Observable, ObservedValueOf, of } from 'rxjs';

/**
 * More type-safe and less error-prone `combineLatest`.
 *
 * @example
 * ```
 * combineLatestInObject({nr: of(123), text: of('hello')})
 *   .subscribe(({nr, text}) => ...)
 * ```
 */
export function combineLatestInObject<T extends Record<string, Observable<unknown>>, K extends keyof T>(source: T) {
  const keys = Object.keys(source);
  const vals = Object.values(source);
  return !vals.length
    ? of({} as { [P in K]: ObservedValueOf<T[P]> })
    : combineLatest(vals).pipe(
        map((results) =>
          keys.reduce(
            (acc, key, index) => ({ ...acc, [key]: results[index] }),
            {} as { [P in K]: ObservedValueOf<T[P]> },
          ),
        ),
      );
}
