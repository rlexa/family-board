import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FbTypewriterDirective } from 'app/shared/directive/typewriter/typewriter.directive.js';
import { FbApplyPipe } from 'app/shared/pipe/apply/apply.pipe.js';
import { interval, map, scan, startWith, tap } from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiPhotos } from '../di/photos-request.di.js';
import { combineLatestInObject } from '../shared/rxjs/combine-latest-in-object.js';
import { photoIndex$, photoNameToUrl } from './slideshow.js';

const rotateMs = 15_000;

/**
 * Idle photo slideshow: pulls the NAS photo list once, then rotates
 * through the cached images. No network requests while idle beyond the
 * occasional list refresh when the board is touched again. Restarts keep
 * the last photo within one page session (see `photoIndex$`).
 */
@Component({
  selector: 'fb-slideshow',
  templateUrl: './slideshow.component.html',
  styleUrl: './slideshow.component.scss',
  imports: [CommonModule, FbApplyPipe, FbTypewriterDirective],
})
export class SlideshowComponent {
  private readonly photos$ = inject(DiPhotos);

  private readonly index$ = interval(rotateMs).pipe(
    startWith(photoIndex$.value),
    scan((index) => index + 1),
    tap((index) => photoIndex$.next(index)),
  );

  protected readonly current$ = combineLatestInObject({
    photos: this.photos$.pipe(map((ii) => ii?.photos)),
    index: this.index$,
  }).pipe(map(({ photos, index }) => (photos?.length ? photos[index % photos.length] : null)));

  protected readonly labels = translations.slideshow;

  protected readonly photoNameToUrl = photoNameToUrl;
}
