import { By } from '@angular/platform-browser';
import type { PhotosResponseDto } from 'generated-sources/family-board/models/photos-response-dto';
import { MockBuilder } from 'ng-mocks';
import { BehaviorSubject } from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiPhotos } from '../di/photos-request.di.js';
import { FbApplyPipe } from '../shared/pipe/apply/apply.pipe.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { SlideshowComponent } from './slideshow.component.js';
import { photoIndex$, photoNameToUrl } from './slideshow.js';

const rotateMs = 15_000;

const photosResponse = (names: string[]): PhotosResponseDto => ({
  photos: names.map((name) => ({ name, mtime: 'mtime1', size: 1 })),
  scannedAt: 'scannedAt1',
});

describe('SlideshowComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<SlideshowComponent>;

  const photos$ = new BehaviorSubject<PhotosResponseDto | null>(null);

  vitest.useFakeTimers({ now: new Date('2000-01-01T12:00:00.000') });

  beforeEach(async () => {
    await MockBuilder(SlideshowComponent).mock(DiPhotos, photos$).keep(FbApplyPipe);

    photos$.next(null);
    photoIndex$.next(0);
    fixture = mockRenderWithSignalInputs(SlideshowComponent, {});
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders the hint without photos`, () => {
    expect(fixture).toMatchSnapshot();
    expect(fixture.debugElement.query(By.css('.hint')).nativeNode.textContent).toBe(translations.slideshow.noPhotos);
  });

  describe(`when photos are available `, () => {
    beforeEach(() => {
      photos$.next(photosResponse(['nam1', 'nam2']));
      fixture.detectChanges();
    });

    it(`renders immediately with the first photo`, () => {
      expect(fixture).toMatchSnapshot();
      const img = fixture.debugElement.query(By.css('img'));
      expect(img.attributes['src']).toBe(photoNameToUrl('nam1'));
      expect(img.attributes['alt']).toBe('nam1');
    });

    it(`rotates through the photos`, () => {
      vi.advanceTimersByTime(rotateMs);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img')).attributes['src']).toBe(photoNameToUrl('nam2'));

      vi.advanceTimersByTime(rotateMs);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img')).attributes['src']).toBe(photoNameToUrl('nam1'));
    });

    it(`keeps the last photo when the slideshow restarts`, () => {
      vi.advanceTimersByTime(rotateMs);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img')).attributes['src']).toBe(photoNameToUrl('nam2'));

      fixture.destroy();
      fixture = mockRenderWithSignalInputs(SlideshowComponent, {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img')).attributes['src']).toBe(photoNameToUrl('nam2'));

      vi.advanceTimersByTime(rotateMs);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img')).attributes['src']).toBe(photoNameToUrl('nam1'));
    });

    it(`shows the hint again when the photo list turns empty`, () => {
      vi.advanceTimersByTime(rotateMs);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img'))).toBeTruthy();

      photos$.next(photosResponse([]));
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('img'))).toBeNull();
      expect(fixture).toMatchSnapshot();
    });
  });
});
