import { inject, InjectionToken } from '@angular/core';
import { Api } from 'generated-sources/family-board/api.js';
import { getState } from 'generated-sources/family-board/fn/api/get-state.js';
import type { SnapshotDto } from 'generated-sources/family-board/models/snapshot-dto';
import { map, Observable, tap } from 'rxjs';
import { StableBusyErrorBody, stableStream } from '../shared/rxjs/rxjs-stable-stream.js';
import { DiStateReload } from './state-reload.di.js';

export const etagKey = 'fb.etag';

/**
 * Conditional fetch of the full snapshot (`ETag`/`If-None-Match` → `304` when
 * unchanged). The ETag lives in the apiCall closure and is only refreshed on
 * a 200 response; a 304 keeps the previous one.
 */
export const DiStateRequest = new InjectionToken<Observable<StableBusyErrorBody<SnapshotDto>>>('State request.', {
  providedIn: 'root',
  factory: () => {
    const api = inject(Api);
    let etag = localStorage.getItem(etagKey);

    return stableStream({
      trigger$: inject(DiStateReload),
      apiCall: () =>
        api.invoke$Response(getState, etag ? { 'If-None-Match': etag } : undefined).pipe(
          tap((res) => {
            const newEtag = res.headers.get('ETag');
            if (newEtag) {
              etag = newEtag;
              localStorage.setItem(etagKey, newEtag);
            }
          }),
          map((res) => res.body),
        ),
    });
  },
});
