import { inject, InjectionToken } from '@angular/core';
import { FbStateSubject } from 'app/shared/rxjs/state-subject.js';
import { CacheValue } from 'app/shared/storage/cache.service.js';
import { LocalStorageCacheName } from 'app/shared/storage/local-storage-cache.service.js';
import { uuid } from 'app/shared/uuid.js';
import { BehaviorSubject } from 'rxjs';

export const DiDeviceId = new InjectionToken<BehaviorSubject<string>>('Device ID.', {
  providedIn: 'root',
  factory: () => new FbStateSubject<string>(uuid()),
});

export class CachedDeviceId implements CacheValue<string> {
  private readonly storageName = inject(LocalStorageCacheName);
  private readonly value$ = inject(DiDeviceId);

  get$() {
    return this.value$;
  }

  name() {
    return 'device-id';
  }

  set(value: string, _: string, __: number) {
    // Cached values come from JSON — a corrupted cache must not poison the token.
    if (typeof value !== 'string') {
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
