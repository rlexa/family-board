import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import localeDeExtra from '@angular/common/locales/extra/de';
import { LOCALE_ID } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from 'app/app.component';
import { provideDiTokens } from 'app/di/di-provider.js';
import { provideStorage } from 'app/shared/storage/storage-provider.js';
import { provideApiConfiguration } from 'generated-sources/family-board/api-configuration.js';

// Register German locale data before bootstrap so pipes (date, currency, number) use it.
registerLocaleData(localeDe, 'de-DE', localeDeExtra);

bootstrapApplication(AppComponent, {
  providers: [
    { provide: LOCALE_ID, useValue: 'de-DE' },
    // Same-origin API; generated fns prefix their contract paths with this root URL.
    provideApiConfiguration(''),
    provideDiTokens(),
    provideStorage({ localStorageCacheKey: 'fb-cache', localStorageCacheVersion: 1 }),
  ],
}).catch((err) => console.error(err));

// Register the service worker outside localhost dev (avoid caching during dev).
if ('serviceWorker' in navigator && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
