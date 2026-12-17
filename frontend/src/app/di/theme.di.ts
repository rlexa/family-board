import { DOCUMENT, inject, InjectionToken } from '@angular/core';
import { FbStateSubject } from 'app/shared/rxjs/state-subject.js';
import { CacheValue } from 'app/shared/storage/cache.service.js';
import { LocalStorageCacheName } from 'app/shared/storage/local-storage-cache.service.js';
import { BehaviorSubject } from 'rxjs';

export type ThemeName = 'dark' | 'dark-green' | 'dark-amber' | 'light';

/** Light/dark surface axis — mirrored onto `<html data-theme>` by the factory subscription. */
export const DiTheme = new InjectionToken<BehaviorSubject<ThemeName>>('Theme name.', {
  providedIn: 'root',
  factory: () => {
    const doc = inject(DOCUMENT);

    const theme$ = new FbStateSubject<ThemeName>('dark');
    theme$.subscribe((name) => {
      doc.documentElement.dataset.theme = name;
    });
    return theme$;
  },
});

export class CachedTheme implements CacheValue<ThemeName> {
  private readonly storageName = inject(LocalStorageCacheName);
  private readonly value$ = inject(DiTheme);

  get$() {
    return this.value$;
  }

  name() {
    return 'theme';
  }

  set(value: ThemeName, _: string, __: number) {
    // Cached values come from JSON — a corrupted cache must not poison the token.
    if (value !== 'dark' && value !== 'dark-green' && value !== 'dark-amber' && value !== 'light') {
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
