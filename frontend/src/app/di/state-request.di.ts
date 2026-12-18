import { inject, InjectionToken } from '@angular/core';
import { Api } from 'generated-sources/family-board/api.js';
import { getState } from 'generated-sources/family-board/fn/api/get-state.js';
import type { SnapshotDto } from 'generated-sources/family-board/models/snapshot-dto';
import { map, Observable, tap } from 'rxjs';
import { StableBusyErrorBody, stableStream } from '../shared/rxjs/rxjs-stable-stream.js';
import { DiStateEtag } from './state-etag.di.js';
import { DiStateReload } from './state-reload.di.js';

/**
 * Conditional fetch of the full snapshot (`ETag`/`If-None-Match` → `304` when
 * unchanged). The ETag is session-scoped (`DiStateEtag`, never persisted —
 * see the token docs) and is only refreshed on a 200 response; a 304 keeps
 * the previous one.
 */
export const DiStateRequest = new InjectionToken<Observable<StableBusyErrorBody<SnapshotDto>>>('State request.', {
  providedIn: 'root',
  factory: () => {
    const api = inject(Api);
    const etag$ = inject(DiStateEtag);

    return stableStream({
      trigger$: inject(DiStateReload),
      apiCall: () =>
        api.invoke$Response(getState, etag$.value ? { 'If-None-Match': etag$.value } : undefined).pipe(
          tap((res) => {
            const newEtag = res.headers.get('ETag');
            if (newEtag) {
              etag$.next(newEtag);
            }
          }),
          map((res) => res.body),
        ),
    });
  },
});
