import { InjectionToken } from '@angular/core';
import { FbStateSubject } from 'app/shared/rxjs/state-subject.js';
import { BehaviorSubject } from 'rxjs';

/**
 * ETag for conditional `/api/state` fetches. **Session-scoped — deliberately
 * not persisted:** a cold store cannot honour a 304 (there is no previous
 * state to be "unchanged" against), so a reload whose cached ETag still
 * matches the server would silently render an empty app. Every fresh page
 * load fetches the full snapshot once; later fetches stay conditional via
 * this in-memory ETag.
 */
export const DiStateEtag = new InjectionToken<BehaviorSubject<string>>('State ETag.', {
  providedIn: 'root',
  factory: () => new FbStateSubject<string>(''),
});
