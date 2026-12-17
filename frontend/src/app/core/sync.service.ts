import { inject, Service } from '@angular/core';
import { Api } from 'generated-sources/family-board/api.js';
import { sync } from 'generated-sources/family-board/fn/api/sync.js';
import type { SyncOpDto } from 'generated-sources/family-board/models/sync-op-dto.js';
import type { SyncOpKind } from 'generated-sources/family-board/models/sync-op-kind.js';
import {
  BehaviorSubject,
  distinctUntilChanged,
  filter,
  firstValueFrom,
  fromEvent,
  map,
  merge,
  shareReplay,
  skip,
  startWith,
  Subscription,
} from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiStateReloadTrigger } from '../di/state-reload.di.js';
import { DiStateRequest } from '../di/state-request.di.js';
import { notNullUndefined } from '../shared/common.js';
import { AutoDestroy } from '../shared/rxjs/auto-destroy.decorator.js';
import { allOps, deleteOps, enqueueOp, queueSize } from './idb.js';
import { Store } from './store.js';

const deviceKey = 'fb.device';

function deviceId() {
  let id = localStorage.getItem(deviceKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(deviceKey, id);
  }
  return id;
}

/**
 * Offline-first sync: writes are queued in IndexedDB and drained when the
 * server is reachable. Reads come from `/api/state` through the di/ request
 * token (SSE-triggered, conditional ETag fetches) — no polling.
 */
@Service()
export class SyncService {
  private readonly api = inject(Api);
  private readonly reloadTrigger = inject(DiStateReloadTrigger);
  private readonly stateRequest = inject(DiStateRequest);
  private readonly store = inject(Store);

  @AutoDestroy() private readonly pending$ = new BehaviorSubject<number>(0);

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

  private draining = false;

  private async drain() {
    if (this.draining || !navigator.onLine) {
      return;
    }
    this.draining = true;
    try {
      const ops = await allOps();
      if (!ops.length) {
        this.pending$.next(0);
        return;
      }
      const res = await firstValueFrom(this.api.invoke(sync, { body: { deviceId: deviceId(), ops } }));
      await deleteOps(res.applied);
      this.pending$.next(await queueSize());
      if (res.rejected.length) {
        this.store.toast(translations.sync.saveFailed);
      }
      // Server has new state — ask for a conditional refetch.
      this.reloadTrigger.next();
    } catch {
      // Server unreachable — ops stay queued; retried on online/focus events.
    } finally {
      this.draining = false;
    }
  }

  start() {
    // Idempotent: tear down any prior subscriptions before re-subscribing.
    this.hydrateSub?.unsubscribe();
    this.drainSub?.unsubscribe();

    // Real bodies only: 304s and transient errors keep the last hydrated state.
    this.hydrateSub = this.stateRequest
      .pipe(
        filter((value) => 'body' in value),
        map((value) => value.body),
        filter(notNullUndefined),
      )
      .subscribe((snapshot) => this.store.hydrate(snapshot));

    // Drain whenever connectivity returns or the window wakes (skip startWith).
    this.drainSub = merge(this.online$.pipe(skip(1)), this.wake$).subscribe(() => void this.drain());
    void this.drain();
  }

  /** Append an op to the queue, update the badge, and try to drain. */
  async enqueue(kind: SyncOpKind, payload: Record<string, unknown>) {
    const op: SyncOpDto = {
      clientTs: new Date().toISOString(),
      kind,
      opId: crypto.randomUUID(),
      payload,
    };
    await enqueueOp(op);
    this.pending$.next(await queueSize());
    void this.drain();
  }
}
