import { TestBed } from '@angular/core/testing';
import 'fake-indexeddb/auto';
import { Api } from 'generated-sources/family-board/api.js';
import { sync } from 'generated-sources/family-board/fn/api/sync.js';
import { MockBuilder } from 'ng-mocks';
import { BehaviorSubject, EMPTY, firstValueFrom, of, Subject } from 'rxjs';
import { translations } from '../../loca/index.js';
import { DiDeviceId } from '../di/device-id.di.js';
import { DiStateReloadTrigger } from '../di/state-reload.di.js';
import { DiStateRequest } from '../di/state-request.di.js';
import { allOps$, deleteOps$ } from './idb.js';
import { Store } from './store.js';
import { SyncService } from './sync.service.js';

describe('SyncService', () => {
  let service: SyncService;
  let api: Api;
  let store: Store;

  beforeEach(async () => {
    await MockBuilder()
      .provide(SyncService)
      .mock(Api)
      .mock(Store)
      .mock(DiDeviceId, new BehaviorSubject('dev-1'))
      .mock(DiStateReloadTrigger, new Subject<void>())
      .mock(DiStateRequest, EMPTY);

    service = TestBed.inject(SyncService);
    api = TestBed.inject(Api);
    store = TestBed.inject(Store);
  });

  it('flushes an enqueued op immediately while online', async () => {
    service.start();
    expect(api.invoke).not.toHaveBeenCalled();

    service.enqueue('member.delete', { id: 'alex-1' });
    await vi.waitFor(() => expect(api.invoke).toHaveBeenCalledTimes(1), { timeout: 2000 });

    expect(api.invoke).toHaveBeenCalledWith(sync, {
      body: {
        deviceId: 'dev-1',
        ops: [expect.objectContaining({ kind: 'member.delete', payload: { id: 'alex-1' } })],
      },
    });
  });

  it('drops server-rejected ops from the queue', async () => {
    // fake-indexeddb persists across tests in this file — start from empty.
    const existing = await firstValueFrom(allOps$());
    await firstValueFrom(deleteOps$(existing.map((op) => op.opId)));

    // Echo each queued op's own opId back as rejected, so the client drops it.
    vi.spyOn(api, 'invoke').mockImplementation(((_fn: unknown, params?: { body?: { ops?: Array<{ opId: string }> } }) =>
      of({
        applied: [],
        rejected: (params?.body?.ops ?? []).map((op) => ({ opId: op.opId, reason: 'boom' })),
      })) as any);

    service.start();
    service.enqueue('member.delete', { id: 'alex-1' });
    await vi.waitFor(() => expect(api.invoke).toHaveBeenCalledTimes(1), { timeout: 2000 });
    await vi.waitFor(async () => expect(await firstValueFrom(allOps$())).toHaveLength(0), { timeout: 2000 });

    expect(store.toast).toHaveBeenCalledWith(translations.sync.saveFailed);
  });

  it('same-millisecond enqueues keep their order and strictly increase clientTs', async () => {
    // fake-indexeddb persists across tests in this file — start from empty.
    const existing = await firstValueFrom(allOps$());
    await firstValueFrom(deleteOps$(existing.map((op) => op.opId)));

    // Mirrors a dialog save burst: item op then its two drafted sub-points,
    // enqueued synchronously. No start() — nothing drains, so all three stay
    // queued for inspection.
    service.enqueue('item.upsert', { id: 'item-1', title: 'Umzug' });
    service.enqueue('substep.upsert', { itemId: 'item-1', title: 'Kartons' });
    service.enqueue('substep.upsert', { itemId: 'item-1', title: 'Autos' });

    await vi.waitFor(async () => expect(await firstValueFrom(allOps$())).toHaveLength(3), { timeout: 2000 });
    const ops = await firstValueFrom(allOps$());
    expect(ops.map((op) => op.kind)).toEqual(['item.upsert', 'substep.upsert', 'substep.upsert']);
    const ts = ops.map((op) => op.clientTs ?? '');
    expect(ts[0] < ts[1]).toBe(true);
    expect(ts[1] < ts[2]).toBe(true);
    await firstValueFrom(deleteOps$(ops.map((op) => op.opId)));
  });
});
