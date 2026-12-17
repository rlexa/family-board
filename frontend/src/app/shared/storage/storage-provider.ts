import { inject, makeEnvironmentProviders, provideAppInitializer, Provider } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CacheService, CacheStoragePart } from './cache.service.js';
import {
  LocalStorageCacheKey,
  LocalStorageCacheService,
  LocalStorageCacheVersion,
} from './local-storage-cache.service.js';

export function provideStorage(cfg: { localStorageCacheKey: string; localStorageCacheVersion: number }) {
  const providers: Provider[] = [
    { provide: LocalStorageCacheKey, useValue: cfg.localStorageCacheKey },
    { provide: LocalStorageCacheVersion, useValue: cfg.localStorageCacheVersion },
    CacheService,
    { provide: CacheStoragePart, multi: true, useClass: LocalStorageCacheService },
  ];

  return makeEnvironmentProviders([
    ...providers,
    // Hold bootstrap until every cached value has been hydrated from storage.
    // `ready$` never completes, so wrap it — initializers await promise/observable completion.
    provideAppInitializer(() => firstValueFrom(inject(CacheService).ready$)),
  ]);
}
