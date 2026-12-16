import { HttpClient } from '@angular/common/http';
import { inject, InjectionToken } from '@angular/core';
import { map, Observable, Subject } from 'rxjs';
import { StableBusyErrorBody, stableLastBody, stableStream } from '../shared/rxjs/rxjs-stable-stream.js';

export interface PhotoMeta {
  name: string;
  mtime: string;
  size: number;
}

export interface PhotosDto {
  photos: PhotoMeta[];
}

export const DiPhotosRequestReload = new InjectionToken<Subject<void>>('Photos request reload.', {
  providedIn: 'root',
  factory: () => new Subject<void>(),
});

export const DiPhotosRequest = new InjectionToken<Observable<StableBusyErrorBody<PhotoMeta[]>>>('Photos request.', {
  providedIn: 'root',
  factory: () => {
    const trigger$ = inject(DiPhotosRequestReload);
    const http = inject(HttpClient);

    return stableStream({ trigger$, apiCall: () => http.get<PhotosDto>('/api/photos').pipe(map((ii) => ii.photos)) });
  },
});

export const DiPhotos = new InjectionToken<Observable<PhotoMeta[] | null>>('Photos.', {
  providedIn: 'root',
  factory: () => stableLastBody(inject(DiPhotosRequest)),
});
