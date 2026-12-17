import { DOCUMENT, inject, InjectionToken } from '@angular/core';
import { FbStateSubject } from 'app/shared/rxjs/state-subject.js';
import { CacheValue } from 'app/shared/storage/cache.service.js';
import { LocalStorageCacheName } from 'app/shared/storage/local-storage-cache.service.js';
import { BehaviorSubject } from 'rxjs';

export type ThemeName = 'dark' | 'light';
export type AccentName = 'blue' | 'green' | 'amber';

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

/** Accent palette axis — mirrored onto `<html data-accent>` by the factory subscription. */
export const DiAccent = new InjectionToken<BehaviorSubject<AccentName>>('Accent name.', {
  providedIn: 'root',
  factory: () => {
    const doc = inject(DOCUMENT);

    const accent$ = new FbStateSubject<AccentName>('blue');
    accent$.subscribe((name) => {
      doc.documentElement.dataset.accent = name;
    });
    return accent$;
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
    if (value !== 'dark' && value !== 'light') {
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

export class CachedAccent implements CacheValue<AccentName> {
  private readonly storageName = inject(LocalStorageCacheName);
  private readonly value$ = inject(DiAccent);

  get$() {
    return this.value$;
  }

  name() {
    return 'accent';
  }

  set(value: AccentName, _: string, __: number) {
    // Cached values come from JSON — a corrupted cache must not poison the token.
    if (value !== 'blue' && value !== 'green' && value !== 'amber') {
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
