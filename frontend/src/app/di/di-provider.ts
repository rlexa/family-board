import { makeEnvironmentProviders, Provider } from '@angular/core';
import { CacheValuePart } from 'app/shared/storage/cache.service.js';
import { CachedDeviceId } from './device-id.di.js';
import { CachedMemberId } from './member-id.di.js';
import { CachedStateEtag } from './state-etag.di.js';
import { CachedAccent, CachedTheme } from './theme.di.js';

export function provideDiTokens() {
  const providers: Provider[] = [
    { provide: CacheValuePart, multi: true, useClass: CachedAccent },
    { provide: CacheValuePart, multi: true, useClass: CachedDeviceId },
    { provide: CacheValuePart, multi: true, useClass: CachedMemberId },
    { provide: CacheValuePart, multi: true, useClass: CachedStateEtag },
    { provide: CacheValuePart, multi: true, useClass: CachedTheme },
  ];

  return makeEnvironmentProviders(providers);
}
