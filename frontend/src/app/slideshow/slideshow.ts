import { getPhoto$Jpeg, GetPhoto$Jpeg$Params } from 'generated-sources/family-board/fn/api/get-photo-jpeg.js';
import { BehaviorSubject } from 'rxjs';

export const photoNameToUrl = (name: string) =>
  getPhoto$Jpeg.PATH.replace(`{${'file' satisfies keyof GetPhoto$Jpeg$Params}}`, encodeURIComponent(name));

/**
 * Slideshow photo index shared across component instances: it keeps its value
 * when the slideshow restarts within one page session (idle → touch → idle)
 * and resets to the first photo when the page loads anew.
 */
export const photoIndex$ = new BehaviorSubject<number>(0);
