import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable, OnDestroy } from '@angular/core';
import { Api } from 'generated-sources/family-board/api.js';
import { getEvents } from 'generated-sources/family-board/fn/api/get-events.js';
import { getState } from 'generated-sources/family-board/fn/api/get-state.js';
import { sync } from 'generated-sources/family-board/fn/api/sync.js';
import type { SyncOpDto } from 'generated-sources/family-board/models/sync-op-dto.js';
import type { SyncOpKind } from 'generated-sources/family-board/models/sync-op-kind.js';
import {
  BehaviorSubject,
  distinctUntilChanged,
  firstValueFrom,
  fromEvent,
  map,
  merge,
  shareReplay,
  skip,
  startWith,
} from 'rxjs';
import { translations } from '../../loca/index.js';
import { AutoDestroy } from '../shared/rxjs/auto-destroy.decorator.js';
import { allOps, deleteOps, enqueueOp, queueSize } from './idb.js';
import { Store } from './store.js';

const etagKey = 'fb.etag';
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
 * server is reachable. Reads come from /api/state over SSE-triggered,
 * conditional (ETag) fetches — no polling.
 */
@Injectable({ providedIn: 'root' })
export class SyncService implements OnDestroy {
  @AutoDestroy() readonly pending$ = new BehaviorSubject<number>(0);

  readonly online$ = merge(
    fromEvent(window, 'online').pipe(map(() => true)),
    fromEvent(window, 'offline').pipe(map(() => false)),
  ).pipe(startWith(navigator.onLine), distinctUntilChanged(), shareReplay({ refCount: true, bufferSize: 1 }));

  private es: EventSource | null = null;
  private esBackoff = 2000;
  private draining = false;

  constructor(
    private api: Api,
    private store: Store,
  ) {}

  ngOnDestroy() {
    this.es?.close();
  }

  start() {
    // Drain whenever connectivity returns (skip the startWith value).
    this.online$.pipe(skip(1)).subscribe(() => void this.drain());
    window.addEventListener('focus', () => {
      void this.refreshState();
      void this.drain();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void this.refreshState();
        void this.drain();
      }
    });
    this.connectSse();
    void this.refreshState();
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

  private async drain() {
    if (this.draining || !navigator.onLine) return;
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
      await this.refreshState();
    } catch {
      // Server unreachable — ops stay queued; retried on online/focus events.
    } finally {
      this.draining = false;
    }
  }

  private connectSse() {
    this.es = new EventSource(getEvents.PATH);
    this.es.addEventListener('changed', () => {
      this.esBackoff = 2000;
      void this.refreshState();
    });
    this.es.onerror = () => {
      this.es?.close();
      this.es = null;
      // Reconnect with capped backoff; only when the connection actually dropped.
      setTimeout(() => this.connectSse(), this.esBackoff);
      this.esBackoff = Math.min(this.esBackoff * 2, 30000);
    };
  }

  /** Conditional fetch of the full snapshot; 304s are cheap. */
  async refreshState() {
    const etag = localStorage.getItem(etagKey);
    try {
      const res = await firstValueFrom(
        this.api.invoke$Response(getState, etag ? { 'If-None-Match': etag } : undefined),
      );
      this.store.hydrate(res.body);
      const newEtag = res.headers.get('ETag');
      if (newEtag) localStorage.setItem(etagKey, newEtag);
    } catch (err) {
      // 304: unchanged. Offline or server error: the store keeps its last hydrated state.
      if (err instanceof HttpErrorResponse && err.status === HttpStatusCode.NotModified) return;
    }
  }
}
