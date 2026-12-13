import { Component, computed, signal } from "@angular/core";

interface PhotoMeta {
  name: string;
  mtime: string;
  size: number;
}

const ROTATE_MS = 15_000;

/**
 * Idle photo slideshow: pulls the NAS photo list once, then rotates
 * through the cached images. No network requests while idle beyond the
 * occasional list refresh when the board is touched again.
 */
@Component({
  selector: "fb-slideshow",
  standalone: true,
  template: `
    <div class="slideshow">
      @if (current()) {
        <img [src]="'/api/photos/' + current()!.name" [alt]="current()!.name" />
      } @else {
        <p class="hint">No photos found — point PHOTO_DIR at your NAS photo folder.</p>
      }
    </div>
  `,
  styles: [`
    .slideshow {
      display: flex; align-items: center; justify-content: center;
      height: 78vh;
    }
    img {
      max-width: 100%; max-height: 78vh; border-radius: 8px;
      object-fit: contain;
    }
    .hint { color: #6b7280; }
  `],
})
export class SlideshowComponent {
  private readonly photos = signal<PhotoMeta[]>([]);
  private readonly index = signal(0);

  readonly current = computed(() => {
    const list = this.photos();
    return list.length ? list[this.index() % list.length] : null;
  });

  constructor() {
    void this.load();
    setInterval(() => this.index.update((i) => i + 1), ROTATE_MS);
  }

  private async load(): Promise<void> {
    try {
      const res = await fetch("/api/photos");
      if (!res.ok) return;
      const body = (await res.json()) as { photos: PhotoMeta[] };
      this.photos.set(body.photos);
    } catch {
      // offline — keep whatever we have
    }
  }
}
