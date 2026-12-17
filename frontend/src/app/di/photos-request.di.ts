import { inject, InjectionToken } from '@angular/core';
import { Api } from 'generated-sources/family-board/api.js';
import { listPhotos } from 'generated-sources/family-board/fn/api/list-photos.js';
import type { PhotosResponseDto } from 'generated-sources/family-board/models/photos-response-dto.js';
import { Observable, Subject } from 'rxjs';
import { StableBusyErrorBody, stableLastBody, stableStream } from '../shared/rxjs/rxjs-stable-stream.js';

export const DiPhotosRequestReload = new InjectionToken<Subject<void>>('Photos request reload.', {
  providedIn: 'root',
  factory: () => new Subject<void>(),
});

export const DiPhotosRequest = new InjectionToken<Observable<StableBusyErrorBody<PhotosResponseDto>>>(
  'Photos request.',
  {
    providedIn: 'root',
    factory: () => {
      const api = inject(Api);
      const trigger$ = inject(DiPhotosRequestReload);

      return stableStream({ trigger$, apiCall: () => api.invoke(listPhotos) });
    },
  },
);

export const DiPhotos = new InjectionToken<Observable<PhotosResponseDto | null>>('Photos.', {
  providedIn: 'root',
  factory: () => stableLastBody(inject(DiPhotosRequest)),
});
