import type { Page } from '@playwright/test';

export interface QueuedOp {
  kind: string;
  opId: string;
}

/**
 * Reads the IndexedDB op queue (db `family-board`, store `ops`, keyPath
 * `opId`) — the offline change queue the sync service drains.
 */
export async function readQueue(page: Page): Promise<QueuedOp[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('family-board', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!db.objectStoreNames.contains('ops')) {
      db.close();
      return [];
    }
    const tx = db.transaction('ops', 'readonly');
    const rows = await new Promise<Array<{ kind: string; opId: string }>>((resolve, reject) => {
      const req = tx.objectStore('ops').getAll();
      req.onsuccess = () => resolve(req.result as Array<{ kind: string; opId: string }>);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.map(({ kind, opId }) => ({ kind, opId }));
  });
}