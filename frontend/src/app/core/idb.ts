import type { SyncOpDto } from 'generated-sources/family-board/models/sync-op-dto';
import {
  defer,
  fromEvent,
  map,
  mapTo,
  merge,
  Observable,
  of,
  retry,
  shareReplay,
  switchMap,
  take,
  throwError,
  timer,
} from 'rxjs';

const dbName = 'family-board';
const storeName = 'ops';

/** One IDB request → observable of its result; first terminal event wins. */
function request$<T>(req: IDBRequest<T>): Observable<T> {
  return merge(
    fromEvent(req, 'success').pipe(
      map(() => req.result),
      take(1),
    ),
    fromEvent(req, 'error').pipe(
      take(1),
      switchMap(() => throwError(() => req.error)),
      take(1),
    ),
  ).pipe(take(1));
}

/** One transaction's terminal event → observable; covers complete/error/abort. */
function transaction$(tx: IDBTransaction): Observable<void> {
  return merge(
    fromEvent(tx, 'complete').pipe(mapTo(undefined), take(1)),
    fromEvent(tx, 'error').pipe(
      take(1),
      switchMap(() => throwError(() => tx.error)),
      take(1),
    ),
    fromEvent(tx, 'abort').pipe(
      take(1),
      switchMap(() => throwError(() => tx.error)),
      take(1),
    ),
  ).pipe(take(1));
}

/**
 * Opens the database once and keeps the connection for the app's lifetime.
 * Retried on transient failures; the result (or final error) is cached.
 */
const db$ = defer(() => {
  const req = indexedDB.open(dbName, 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore(storeName, { keyPath: 'opId' });
  };
  return request$(req);
}).pipe(retry({ count: 3, delay: () => timer(500) }), shareReplay({ bufferSize: 1, refCount: false }));

/** Append an op to the queue. */
export function enqueueOp$(op: SyncOpDto): Observable<void> {
  return db$.pipe(
    switchMap((db) =>
      defer(() => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(op);
        return transaction$(tx);
      }),
    ),
  );
}

/**
 * All queued ops in clientTs (enqueue) order — not primary-key order. The
 * drain must preserve enqueue order so dependent ops (a substep after its
 * item) reach the server after their prerequisite. clientTs is optional in
 * the DTO; missing timestamps sort first (defensive — every enqueue site
 * sets one, and SyncService keeps it strictly increasing).
 */
export function allOps$(): Observable<SyncOpDto[]> {
  return db$.pipe(
    switchMap((db) =>
      defer(() =>
        request$(db.transaction(storeName, 'readonly').objectStore(storeName).getAll() as IDBRequest<SyncOpDto[]>),
      ),
    ),
    map((ops) => [...ops].sort((a, b) => (a.clientTs ?? '').localeCompare(b.clientTs ?? ''))),
  );
}

/** Delete queued ops by id; no-op for an empty list (never opens the DB). */
export function deleteOps$(opIds: readonly string[]): Observable<void> {
  if (!opIds.length) {
    return of(undefined);
  }
  return db$.pipe(
    switchMap((db) =>
      defer(() => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const id of opIds) {
          store.delete(id);
        }
        return transaction$(tx);
      }),
    ),
  );
}

/** Number of queued ops. */
export function queueSize$(): Observable<number> {
  return db$.pipe(
    switchMap((db) => defer(() => request$(db.transaction(storeName, 'readonly').objectStore(storeName).count()))),
  );
}
