import { InjectionToken } from '@angular/core';
import { getEvents } from 'generated-sources/family-board/fn/api/get-events.js';
import { Observable, shareReplay } from 'rxjs';

/** Lifecycle events of the server SSE connection. */
export type ServerEvent = 'changed' | 'down' | 'up';

const retryMsStart = 2000;
const retryMsCap = 30_000;

/**
 * SSE connection to `/api/events`. Emits `'changed'` on a server ping, `'up'`
 * when (re)connected, `'down'` when dropped. Owns the EventSource lifecycle:
 * connecting, capped-backoff reconnect, and teardown on unsubscribe.
 */
export const DiServerEvents = new InjectionToken<Observable<ServerEvent>>('Server events.', {
  providedIn: 'root',
  factory: () =>
    new Observable<ServerEvent>((subscriber) => {
      let es: EventSource | null = null;
      let retryMs = retryMsStart;
      let retryTimer: ReturnType<typeof setTimeout> | undefined;

      const connect = () => {
        es = new EventSource(getEvents.PATH);
        es.onopen = () => subscriber.next('up');
        es.addEventListener('changed', () => subscriber.next('changed'));
        es.onerror = () => {
          subscriber.next('down');
          es?.close();
          es = null;
          // Reconnect with capped backoff; reset on a successful (re)open.
          retryTimer = setTimeout(connect, retryMs);
          retryMs = Math.min(retryMs * 2, retryMsCap);
        };
      };

      connect();

      return () => {
        clearTimeout(retryTimer);
        es?.close();
        es = null;
      };
    }).pipe(shareReplay({ refCount: true, bufferSize: 0 })),
});
