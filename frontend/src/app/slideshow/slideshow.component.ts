import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FbApplyPipe } from 'app/shared/pipe/apply/apply.pipe.js';
import { getPhoto$Jpeg, type GetPhoto$Jpeg$Params } from 'generated-sources/family-board/fn/api/get-photo-jpeg.js';
import { interval, map } from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiPhotos } from '../di/photos-request.di.js';
import { combineLatestInObject } from '../shared/rxjs/combine-latest-in-object.js';

const rotateMs = 15_000;

/** Path parameter placeholder, typed against the generated params — a contract rename breaks the build here. */
const fileParam: keyof GetPhoto$Jpeg$Params = 'file';

/**
 * Idle photo slideshow: pulls the NAS photo list once, then rotates
 * through the cached images. No network requests while idle beyond the
 * occasional list refresh when the board is touched again.
 */
@Component({
  selector: 'fb-slideshow',
  templateUrl: './slideshow.component.html',
  styleUrl: './slideshow.component.scss',
  imports: [CommonModule, FbApplyPipe],
})
export class SlideshowComponent {
  private readonly photos$ = inject(DiPhotos);

  private readonly index$ = interval(rotateMs);

  protected readonly current$ = combineLatestInObject({
    photos: this.photos$.pipe(map((ii) => ii?.photos)),
    index: this.index$.pipe(map((next) => next + 1)),
  }).pipe(map(({ photos, index }) => (photos?.length ? photos[index % photos.length] : null)));

  protected readonly labels = translations.slideshow;

  /** Photo file URL from the contract path, filename percent-encoded. */
  protected photoUrl(name: string) {
    return getPhoto$Jpeg.PATH.replace(`{${fileParam}}`, encodeURIComponent(name));
  }
}
