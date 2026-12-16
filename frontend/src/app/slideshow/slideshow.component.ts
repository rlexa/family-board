import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { interval, map } from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiPhotos } from '../di/fondsjahr-request.di.js';
import { combineLatestInObject } from '../shared/rxjs/combine-latest-in-object.js';

const rotateMs = 15_000;

/**
 * Idle photo slideshow: pulls the NAS photo list once, then rotates
 * through the cached images. No network requests while idle beyond the
 * occasional list refresh when the board is touched again.
 */
@Component({
  selector: 'fb-slideshow',
  templateUrl: './slideshow.component.html',
  styleUrl: './slideshow.component.scss',
  imports: [CommonModule],
})
export class SlideshowComponent {
  private readonly photos$ = inject(DiPhotos);

  private readonly index$ = interval(rotateMs);

  protected readonly current$ = combineLatestInObject({
    photos: this.photos$.pipe(map((ii) => ii?.photos)),
    index: this.index$.pipe(map((next) => next + 1)),
  }).pipe(map(({ photos, index }) => (photos?.length ? photos[index % photos.length] : null)));

  protected readonly labels = translations.slideshow;
}
