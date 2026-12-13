import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { BehaviorSubject, interval, map, Observable } from 'rxjs';
import { translations } from '../../loca/index.js';
import { AutoDestroy } from '../shared/rxjs/auto-destroy.decorator.js';
import { combineLatestInObject } from '../shared/rxjs/combine-latest-in-object.js';

interface PhotoMeta {
  name: string;
  mtime: string;
  size: number;
}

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
  @AutoDestroy() private readonly photos$ = new BehaviorSubject<PhotoMeta[]>([]);
  private readonly index$ = interval(rotateMs);

  protected readonly current$: Observable<PhotoMeta | null> = combineLatestInObject({
    photos: this.photos$,
    index: this.index$.pipe(map((next) => next + 1)),
  }).pipe(map(({ photos, index }) => (photos.length ? photos[index % photos.length] : null)));

  protected readonly labels = translations.slideshow;

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const res = await fetch('/api/photos');
      if (!res.ok) return;
      const body = (await res.json()) as { photos: PhotoMeta[] };
      this.photos$.next(body.photos);
    } catch {
      // offline — keep whatever we have
    }
  }
}
