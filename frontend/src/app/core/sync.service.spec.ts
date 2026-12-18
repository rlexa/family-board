import { TestBed } from '@angular/core/testing';
import 'fake-indexeddb/auto';
import { Api } from 'generated-sources/family-board/api.js';
import { sync } from 'generated-sources/family-board/fn/api/sync.js';
import { MockBuilder } from 'ng-mocks';
import { BehaviorSubject, EMPTY, Subject } from 'rxjs';
import { DiDeviceId } from '../di/device-id.di.js';
import { DiStateReloadTrigger } from '../di/state-reload.di.js';
import { DiStateRequest } from '../di/state-request.di.js';
import { Store } from './store.js';
import { SyncService } from './sync.service.js';

describe('SyncService', () => {
  let service: SyncService;
  let api: Api;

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
});
