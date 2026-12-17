import { inject, InjectionToken } from '@angular/core';
import { FbStateSubject } from 'app/shared/rxjs/state-subject.js';
import { CacheValue } from 'app/shared/storage/cache.service.js';
import { LocalStorageCacheName } from 'app/shared/storage/local-storage-cache.service.js';
import { BehaviorSubject } from 'rxjs';

export const DiMemberId = new InjectionToken<BehaviorSubject<string | null>>('Current member ID.', {
  providedIn: 'root',
  factory: () => new FbStateSubject<string | null>(null),
});

export class CachedMemberId implements CacheValue<string | null> {
  private readonly storageName = inject(LocalStorageCacheName);
  private readonly value$ = inject(DiMemberId);

  get$() {
    return this.value$;
  }

  name() {
    return 'member-id';
  }

  set(value: string | null, _: string, __: number) {
    // Cached values come from JSON — a corrupted cache must not poison the token.
    if (value !== null && typeof value !== 'string') {
      return;
    }
    this.value$.next(value);
  }

  canLoad(storageName: string, version: number): boolean {
    // Version 0 counts as unversioned — never hydrate from it.
    return storageName === this.storageName && version > 0;
  }

  canSave(storageName: string) {
    return storageName === this.storageName;
  }
}
