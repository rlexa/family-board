import { DestroyRef, inject, Injectable, InjectionToken } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, combineLatest, merge, Observable, of } from 'rxjs';
import {
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  map,
  pairwise,
  startWith,
  switchMap,
  take,
  tap,
} from 'rxjs/operators';
import { jsonEqual } from '../common.js';
import { AutoDestroy } from '../rxjs/auto-destroy.decorator.js';

function findDouble(ids: string[]): string | null {
  const check: string[] = [];
  ids.forEach((ii) => {
    if (check.includes(ii)) {
      return ii;
    } else {
      check.push(ii);
    }
  });
  return null;
}

export type CachedMap = Record<string, unknown>;

export interface CachedMapVersion {
  cache?: CachedMap | null;
  version?: number | null;
}

interface Cache extends CachedMapVersion {
  name: string;
}

/**
 * Implement and provide as `multi:true CacheStoragePart`.
 *
 * **IMPORTANT:** order of custom storage providers leads to who-overrides-who.
 */
export interface CacheStorage {
  /** Load stored cache (start-up init) */
  load$(): Observable<CachedMapVersion>;

  /** **UNIQUE** storage name */
  name(): string;

  /** Store cache */
  save$(cache: CachedMapVersion): Observable<boolean>;

  /** Current stored cache version (**increment on new fields**) */
  version(): number;
}

/** Storage compatibility adapter */
export interface CacheCompatibility {
  canLoad(storageName: string, version: number): boolean;
  canSave(storageName: string): boolean;
}

/** Implement and provide as `multi:true CacheValuePart` */
export interface CacheValue<T> extends CacheCompatibility {
  /** Watcher for writing to cache */
  get$(): Observable<T>;

  /** **UNIQUE** name of value in cache */
  name(): string;

  /** Initializer from cache */
  set(value: T, storageName: string, version: number): void;
}

/**
 * @example
 * ```
 * {provide: CacheStoragePart, multi: true, useClass: MyStorage},
 * ```
 */
export const CacheStoragePart = new InjectionToken<CacheStorage>(`Cache storage implementation for load/save.`);

/**
 * @example
 * ```
 * {provide: CacheValue, multi: true, useClass: MyCachedValue},
 * ```
 */
export const CacheValuePart = new InjectionToken<CacheValue<unknown>>(`Cached value implementation for load/save.`);

const isLoggingDebug = false;
const isLoggingWarning = false;

/**
 * Multi-storage multi-value cache.
 *
 * Add storages using `CacheStoragePart`.
 * Add values using `CacheValuePart`.
 */
@Injectable()
export class CacheService {
  constructor() {
    if (isLoggingDebug) {
      console.debug(
        `Cache has ${this.caches.length} storage targets (${this.caches.map((ii) => ii.name() || '???').join(', ')}).`,
      );

      console.debug(
        `Cache has ${this.cachedValues?.length ?? 0} values (${this.cachedValues?.map((ii) => ii.name() || '???').join(', ')}).`,
      );
    }

    const doubleStorage = findDouble(this.caches.map((ii) => ii.name()));
    if (doubleStorage) {
      throw new Error(`Cache has non-unique storage name ${doubleStorage}`);
    }

    const doubleValue = findDouble((this.cachedValues ?? []).map((ii) => ii.name()));
    if (doubleValue) {
      throw new Error(`Cache has non-unique value name ${doubleValue}`);
    }

    this.init();
  }

  private readonly caches = inject(CacheStoragePart) as unknown as CacheStorage[];
  private readonly cachedValues = inject(CacheValuePart, { optional: true }) as unknown as CacheValue<unknown>[] | null;
  private readonly destroyRef = inject(DestroyRef);

  @AutoDestroy() private readonly initialized$ = new BehaviorSubject(false);

  private readonly initialCaches$ = combineLatest(
    this.caches.map((cache) =>
      cache.load$().pipe(
        take(1),
        map((ii) => {
          const ret: Cache = { name: cache.name(), cache: ii.cache ?? null, version: ii.version ?? null };
          if (isLoggingDebug) {
            console.debug(`Cache read:`, ret);
          }
          return ret;
        }),
        catchError((err: unknown) => {
          if (isLoggingWarning) {
            console.warn(`Cache failed to read storage ${cache.name()}.`, err);
          }
          return of<Cache>({ name: cache.name(), cache: null, version: null });
        }),
      ),
    ),
  );

  readonly ready$ = this.initialized$.asObservable();

  private init() {
    this.initialCaches$
      .pipe(
        switchMap((caches) => this.initializeValues$(caches)),
        switchMap((caches) => this.syncCaches$(caches)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private initializeValues$ = (cachedMaps: Cache[]) =>
    of(cachedMaps).pipe(
      map((caches) =>
        caches.filter(
          (ii) => typeof ii.version === 'number' && ii.version >= 0 && ii.cache && typeof ii.cache === 'object',
        ),
      ),
      tap((caches) => {
        caches.forEach((cache) =>
          this.cachedValues
            ?.filter((ii) => cache.cache && ii.name() in cache.cache && ii.canLoad(cache.name, cache.version ?? 0))
            .forEach((ii) => ii.set(cache.cache?.[ii.name()], cache.name, cache.version ?? 0)),
        );
        if (isLoggingDebug) {
          console.debug(`Cache initialized, now watching values.`);
        }
        this.initialized$.next(true);
      }),
    );

  private syncCaches$ = (currentCaches: Cache[]) =>
    merge(
      ...this.caches.map((cache) =>
        this.syncToCache$(cache, currentCaches.find((ii) => ii.name === cache.name())?.cache ?? null),
      ),
    );

  private syncToCache$ = (storage: CacheStorage, currentCachedMap: CachedMap | null) =>
    combineLatest(
      (this.cachedValues ?? [])
        .filter((ii) => ii.canSave(storage.name()))
        .map((ii) => ii.get$().pipe(map((value) => ({ [ii.name()]: value }) as CachedMap))),
    ).pipe(
      map((vals) => vals.reduce<CachedMap>((acc, val) => Object.assign(acc, val), {})),
      // next 4 lines make sure that the current cache is not...
      // ...immediately overwritten with the same map (important for remote caches)
      startWith(currentCachedMap),
      distinctUntilChanged(jsonEqual),
      pairwise(),
      map(([, newValue]) => newValue),
      debounceTime(0),
      map<CachedMap | null, CachedMapVersion>((cache) => ({ cache, version: storage.version() })),
      concatMap((val) =>
        storage.save$(val).pipe(
          tap((result) => {
            if (!result && isLoggingWarning) {
              console.warn(`Cache write failed for "${storage.name()}"`, val);
            } else if (result && isLoggingDebug) {
              console.debug(`Cache write "${storage.name()}" = `, val);
            }
          }),
        ),
      ),
    );
}
