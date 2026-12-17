import { inject, Injectable, InjectionToken } from '@angular/core';
import { of } from 'rxjs';
import { CachedMapVersion, CacheStorage } from './cache.service.js';
import { JsonLocalStorageService } from './json-local-storage.service.js';

const defaultLocalStorageKey = `fb-local-cache`;
const defaultLocalStorageVersion = 1;
const isLogging = false;

/** localStorage cache identifier */
export const LocalStorageCacheName = new InjectionToken<string>(`LocalStorage cache name`, {
  providedIn: 'root',
  factory: () => `localStorage`,
});

/** localStorage cache key */
export const LocalStorageCacheKey = new InjectionToken<string>(
  `LocalStorage key for caching (default "${defaultLocalStorageKey}").`,
);

/** localStorage cache version */
export const LocalStorageCacheVersion = new InjectionToken<number>(
  `LocalStorage version for caching (default ${defaultLocalStorageVersion}).`,
);

/** `CacheStorage` localStorage part */
@Injectable()
export class LocalStorageCacheService implements CacheStorage {
  constructor() {
    this.init();
  }

  private readonly jsonLocalStorageService = inject(JsonLocalStorageService);
  private readonly localStorageKey = inject(LocalStorageCacheKey, { optional: true });
  private readonly localStorageName = inject(LocalStorageCacheName);
  private readonly localStorageVersion = inject(LocalStorageCacheVersion, { optional: true });

  private readonly key = this.localStorageKey || defaultLocalStorageKey;

  private readonly ver =
    this.localStorageVersion == null || isNaN(this.localStorageVersion) || this.localStorageVersion < 0
      ? defaultLocalStorageVersion
      : this.localStorageVersion;

  name = () => this.localStorageName;
  version = () => this.ver;

  load$ = () => of(this.jsonLocalStorageService.get<CachedMapVersion>(this.key) ?? {});

  save$(cache: CachedMapVersion) {
    return of(this.jsonLocalStorageService.set(this.key, cache));
  }

  private init() {
    if (this.localStorageKey !== this.key && isLogging) {
      console.info(`Cache storage ${this.name()} key not set, defaulting to "${this.key}"`);
    }

    if (this.localStorageVersion !== this.ver && isLogging) {
      console.info(`Cache storage ${this.name()} version not set or invalid, defaulting to "${this.ver}"`);
    }
  }
}
