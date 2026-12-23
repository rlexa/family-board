import 'fake-indexeddb/auto';
import type { SyncOpDto } from 'generated-sources/family-board/models/sync-op-dto.js';
import { firstValueFrom } from 'rxjs';
import { allOps$, deleteOps$, enqueueOp$, queueSize$ } from './idb.js';

const op = (opId: string): SyncOpDto => ({
  clientTs: new Date().toISOString(),
  kind: 'item.upsert',
  opId,
  payload: { title: 'test' },
});

describe('idb', () => {
  it('enqueueOp$ → allOps$ round-trips an op', async () => {
    const queued = op('op-roundtrip');
    await firstValueFrom(enqueueOp$(queued));
    const ops = await firstValueFrom(allOps$());
    expect(ops).toContainEqual(queued);
    await firstValueFrom(deleteOps$([queued.opId]));
  });

  it('queueSize$ counts queued ops', async () => {
    const before = await firstValueFrom(queueSize$());
    const a = op('op-count-a');
    const b = op('op-count-b');
    await firstValueFrom(enqueueOp$(a));
    await firstValueFrom(enqueueOp$(b));
    expect(await firstValueFrom(queueSize$())).toBe(before + 2);
    await firstValueFrom(deleteOps$([a.opId, b.opId]));
    expect(await firstValueFrom(queueSize$())).toBe(before);
  });

  it('deleteOps$ removes only the given ids', async () => {
    const kept = op('op-kept');
    const removed = op('op-removed');
    await firstValueFrom(enqueueOp$(kept));
    await firstValueFrom(enqueueOp$(removed));
    await firstValueFrom(deleteOps$([removed.opId]));
    const ops = await firstValueFrom(allOps$());
    expect(ops.some((o) => o.opId === removed.opId)).toBe(false);
    expect(ops.some((o) => o.opId === kept.opId)).toBe(true);
    await firstValueFrom(deleteOps$([kept.opId]));
  });

  it('deleteOps$([]) completes synchronously without touching the DB', () => {
    let completed = false;
    deleteOps$([]).subscribe({ complete: () => (completed = true) });
    expect(completed).toBe(true);
  });

  it('allOps$ sorts by clientTs, not by opId primary key', async () => {
    // Enqueue order deliberately contradicts opId order: 'op-alpha' < 'op-zulu'
    // as primary keys, but op-zulu was enqueued first.
    const mk = (opId: string, clientTs: string): SyncOpDto => ({
      clientTs,
      kind: 'tag.upsert',
      opId,
      payload: { name: 'x' },
    });
    const first = mk('op-zulu', '2026-01-01T00:00:00.000Z');
    const second = mk('op-alpha', '2026-01-01T00:00:01.000Z');
    await firstValueFrom(enqueueOp$(first));
    await firstValueFrom(enqueueOp$(second));
    const ids = (await firstValueFrom(allOps$())).map((op) => op.opId);
    expect(ids.indexOf('op-zulu')).toBeLessThan(ids.indexOf('op-alpha'));
    await firstValueFrom(deleteOps$([first.opId, second.opId]));
  });
});
