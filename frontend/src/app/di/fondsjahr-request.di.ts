import { HttpClient } from '@angular/common/http';
import { inject, InjectionToken } from '@angular/core';
import { map, Observable, Subject } from 'rxjs';
import type { PhotoMetaDto } from '../../../generated-sources/family-board/models/photo-meta-dto';
import type { PhotosResponseDto } from '../../../generated-sources/family-board/models/photos-response-dto';
import { StableBusyErrorBody, stableLastBody, stableStream } from '../shared/rxjs/rxjs-stable-stream.js';

export type { PhotoMetaDto };

export const DiPhotosRequestReload = new InjectionToken<Subject<void>>('Photos request reload.', {
  providedIn: 'root',
  factory: () => new Subject<void>(),
});

export const DiPhotosRequest = new InjectionToken<Observable<StableBusyErrorBody<PhotoMetaDto[]>>>('Photos request.', {
  providedIn: 'root',
  factory: () => {
    const trigger$ = inject(DiPhotosRequestReload);
    const http = inject(HttpClient);

    return stableStream({
      trigger$,
      apiCall: () => http.get<PhotosResponseDto>('/api/photos').pipe(map((ii) => ii.photos)),
    });
  },
});

export const DiPhotos = new InjectionToken<Observable<PhotoMetaDto[] | null>>('Photos.', {
  providedIn: 'root',
  factory: () => stableLastBody(inject(DiPhotosRequest)),
});
