import { makeEnvironmentProviders, Provider } from '@angular/core';
import { CacheValuePart } from 'app/shared/storage/cache.service.js';
import { CachedDeviceId } from './device-id.di.js';
import { CachedStateEtag } from './state-etag.di.js';

export function provideDiTokens() {
  const providers: Provider[] = [
    { provide: CacheValuePart, multi: true, useClass: CachedDeviceId },
    { provide: CacheValuePart, multi: true, useClass: CachedStateEtag },
  ];

  return makeEnvironmentProviders(providers);
}
