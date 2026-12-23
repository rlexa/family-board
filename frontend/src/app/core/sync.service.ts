import { inject, Service } from '@angular/core';
import { Api } from 'generated-sources/family-board/api.js';
import { sync } from 'generated-sources/family-board/fn/api/sync.js';
import type { SyncOpKind } from 'generated-sources/family-board/models/sync-op-kind.js';
import {
  catchError,
  concatMap,
  distinctUntilChanged,
  filter,
  fromEvent,
  map,
  merge,
  Observable,
  of,
  shareReplay,
  skip,
  startWith,
  Subject,
  Subscription,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiDeviceId } from '../di/device-id.di.js';
import { DiStateReloadTrigger } from '../di/state-reload.di.js';
import { DiStateRequest } from '../di/state-request.di.js';
import { notNullUndefined } from '../shared/common.js';
import { dateToIso } from '../shared/date/stringify.js';
import { AutoDestroy } from '../shared/rxjs/auto-destroy.decorator.js';
import { stableStream } from '../shared/rxjs/rxjs-stable-stream.js';
import { uuid } from '../shared/uuid.js';
import { allOps$, deleteOps$, enqueueOp$, queueSize$ } from './idb.js';
import { Store } from './store.js';

/**
 * Offline-first sync: writes are queued in IndexedDB and drained when the
 * server is reachable. Reads come from `/api/state` through the di/ request
 * token (SSE-triggered, conditional ETag fetches) — no polling.
 */
@Service()
export class SyncService {
  private readonly api = inject(Api);
  private readonly deviceId = inject(DiDeviceId);
  private readonly reloadTrigger = inject(DiStateReloadTrigger);
  private readonly stateRequest = inject(DiStateRequest);
  private readonly store = inject(Store);

  /** Emitted after every queue mutation (enqueue or drain-delete). */
  @AutoDestroy() private readonly queueMutated$ = new Subject<void>();

  /** Enqueues join the serialized drain stream here. */
  @AutoDestroy() private readonly drainRequest$ = new Subject<void>();

  /** Caller requests; consumed by init(), which writes them to IDB. */
  @AutoDestroy() private readonly enqueue$ = new Subject<{ kind: SyncOpKind; payload: Record<string, unknown> }>();

  /** Badge count — re-read from the queue after every mutation. */
  private readonly pending$ = stableStream({ trigger$: this.queueMutated$, apiCall: queueSize$ }).pipe(
    filter((body) => !body.busy && !('error' in body)),
    map((body) => body.body ?? 0),
  );

  private readonly online$ = merge(
    fromEvent(window, 'online').pipe(map(() => true)),
    fromEvent(window, 'offline').pipe(map(() => false)),
  ).pipe(startWith(navigator.onLine), distinctUntilChanged(), shareReplay({ refCount: true, bufferSize: 1 }));

  /** Window wake events that retry queued ops. */
  private readonly wake$ = merge(
    fromEvent(window, 'focus'),
    fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible')),
  );

  @AutoDestroy() private hydrateSub?: Subscription;
  @AutoDestroy() private drainSub?: Subscription;
  @AutoDestroy() private pendingSub?: Subscription;

  /** Millisecond source for op clientTs; bumped on same-ms ties to keep
   *  enqueue order recoverable from the queue (see idb.ts allOps$). */
  private clientTsMs = 0;

  constructor() {
    this.init();
  }

  /** Serialized drain pipeline: read queue → POST → delete applied + rejected ops. */
  private drainOnce$(): Observable<void> {
    // take(1): grab the current device id once so the source completes. A live
    // BehaviorSubject never completes, which would pin concatMap's first drain
    // forever and stop later enqueued ops from flushing while online.
    return this.deviceId.pipe(
      take(1),
      switchMap((deviceId) => allOps$().pipe(map((ops) => ({ deviceId, ops })))),
      switchMap(({ deviceId, ops }) => (ops.length ? this.api.invoke(sync, { body: { deviceId, ops } }) : of(null))),
      switchMap((res) => {
        if (!res) {
          return of(undefined);
        }
        // Rejected ops are dropped too: they are deterministically invalid and
        // would re-fail on every retry forever (e.g. an op kind a stale server
        // doesn't know). The toast still surfaces the lost change.
        const doneIds = [...res.applied, ...res.rejected.map((entry) => entry.opId)];
        return deleteOps$(doneIds).pipe(
          tap(() => {
            if (res.rejected.length) {
              this.store.toast(translations.sync.saveFailed);
            }
            this.queueMutated$.next();
            // Server has new state — ask for a conditional refetch.
            this.reloadTrigger.next();
          }),
        );
      }),
      // Server unreachable — ops stay queued; retried on online/focus events.
      catchError(() => of(undefined)),
    );
  }

  start() {
    // Idempotent: tear down any prior subscriptions before re-subscribing.
    this.hydrateSub?.unsubscribe();
    this.drainSub?.unsubscribe();
    this.pendingSub?.unsubscribe();

    // Real bodies only: 304s and transient errors keep the last hydrated state.
    this.hydrateSub = this.stateRequest
      .pipe(
        filter((value) => 'body' in value),
        map((value) => value.body),
        filter(notNullUndefined),
      )
      .subscribe((snapshot) => this.store.hydrate(snapshot));

    // Keep the badge stream warm so the count stays current without a UI reader.
    this.pendingSub = this.pending$.subscribe();

    // Drain whenever connectivity returns, the window wakes, or an op is
    // enqueued; concatMap serializes so concurrent drains can't interleave
    // (the old `draining` flag). Offline wakes are filtered out.
    this.drainSub = merge(this.online$.pipe(skip(1)), this.wake$, this.drainRequest$)
      .pipe(
        filter(() => navigator.onLine),
        concatMap(() => this.drainOnce$()),
      )
      .subscribe();
    // Initial drain, serialized through the same stream.
    this.drainRequest$.next();
  }

  /** Append an op to the queue, refresh the badge, and try to drain. */
  enqueue(kind: SyncOpKind, payload: Record<string, unknown>): void {
    this.enqueue$.next({ kind, payload });
  }

  /**
   * Strictly increasing client-side ISO timestamp: ops enqueued within the
   * same millisecond (a dialog save burst) bump past the previous one, so
   * the IDB clientTs sort reproduces the enqueue order exactly.
   */
  private nextClientTs(): string {
    this.clientTsMs = Math.max(Date.now(), this.clientTsMs + 1);
    return dateToIso(new Date(this.clientTsMs));
  }

  /**
   * Consumes enqueue requests: writes the op to IDB, then pings the badge
   * and drain streams. catchError per item so one failed write can't
   * terminate the stream and silently drop later enqueues.
   */
  private init(): void {
    this.enqueue$
      .pipe(
        switchMap(({ kind, payload }) =>
          enqueueOp$({ clientTs: this.nextClientTs(), kind, opId: uuid(), payload }).pipe(
            tap(() => {
              this.queueMutated$.next();
              this.drainRequest$.next();
            }),
            catchError(() => {
              this.store.toast(translations.sync.saveFailed);
              return of(undefined);
            }),
          ),
        ),
      )
      .subscribe();
  }
}
