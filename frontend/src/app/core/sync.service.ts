import { Injectable, OnDestroy } from '@angular/core';
import {
  BehaviorSubject,
  distinctUntilChanged,
  fromEvent,
  map,
  merge,
  Observable,
  shareReplay,
  skip,
  startWith,
} from 'rxjs';
import { translations } from '../../loca/index.js';
import { AutoDestroy } from '../shared/rxjs/auto-destroy.decorator.js';
import { allOps, deleteOps, enqueueOp, queueSize } from './idb.js';
import type { Snapshot, SyncOp, SyncOpKind } from './models.js';
import { Store } from './store.js';

const etagKey = 'fb.etag';
const deviceKey = 'fb.device';

function deviceId(): string {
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

  readonly online$: Observable<boolean> = merge(
    fromEvent(window, 'online').pipe(map(() => true)),
    fromEvent(window, 'offline').pipe(map(() => false)),
  ).pipe(startWith(navigator.onLine), distinctUntilChanged(), shareReplay({ refCount: true, bufferSize: 1 }));

  private es: EventSource | null = null;
  private esBackoff = 2000;
  private draining = false;

  constructor(private store: Store) {}

  ngOnDestroy() {
    this.es?.close();
  }

  start(): void {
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
  async enqueue(kind: SyncOpKind, payload: Record<string, unknown>): Promise<void> {
    const op: SyncOp = {
      clientTs: new Date().toISOString(),
      kind,
      opId: crypto.randomUUID(),
      payload,
    };
    await enqueueOp(op);
    this.pending$.next(await queueSize());
    void this.drain();
  }

  private async drain(): Promise<void> {
    if (this.draining || !navigator.onLine) return;
    this.draining = true;
    try {
      const ops = await allOps();
      if (!ops.length) {
        this.pending$.next(0);
        return;
      }
      const res = await fetch('/api/sync', {
        body: JSON.stringify({ deviceId: deviceId(), ops }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      if (!res.ok) throw new Error(`sync failed: ${res.status}`);
      const body = (await res.json()) as { applied: string[]; rejected: Array<{ reason: string }> };
      await deleteOps(body.applied);
      this.pending$.next(await queueSize());
      if (body.rejected.length) {
        this.store.toast(translations.sync.saveFailed);
      }
      await this.refreshState();
    } catch {
      // Server unreachable — ops stay queued; retried on online/focus events.
    } finally {
      this.draining = false;
    }
  }

  private connectSse(): void {
    this.es = new EventSource('/api/events');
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
  async refreshState(): Promise<void> {
    try {
      const etag = localStorage.getItem(etagKey);
      const headers: Record<string, string> = etag ? { 'If-None-Match': etag } : {};
      const res = await fetch('/api/state', { headers });
      if (res.status === 304) return;
      if (!res.ok) return;
      const snapshot = (await res.json()) as Snapshot;
      this.store.hydrate(snapshot);
      const newEtag = res.headers.get('ETag');
      if (newEtag) localStorage.setItem(etagKey, newEtag);
    } catch {
      // Offline: the store keeps its last hydrated state.
    }
  }
}
