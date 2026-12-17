import { TestBed } from '@angular/core/testing';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { firstValueFrom } from 'rxjs';
import { JsonLocalStorageService } from './json-local-storage.service.js';
import {
  LocalStorageCacheKey,
  LocalStorageCacheService,
  LocalStorageCacheVersion,
} from './local-storage-cache.service.js';

describe('LocalStorageCacheService', () => {
  let instance: LocalStorageCacheService;

  beforeEach(async () => {
    await MockBuilder()
      .provide(LocalStorageCacheService)
      .mock(JsonLocalStorageService, {
        get: vi.fn(() => ({ hi: 123 }) as never),
        set: vi.fn(() => true),
      })
      .mock(LocalStorageCacheKey, 'keykey')
      .mock(LocalStorageCacheVersion, 11);

    instance = TestBed.inject(LocalStorageCacheService);
  });

  test('creates instance', () => expect(instance).toBeTruthy());

  test('has name', () => expect(instance.name()).toBe(`localStorage`));
  test('has version', () => expect(instance.version()).toBe(11));

  test(`loads`, async () => {
    await expect(firstValueFrom(instance.load$())).resolves.toStrictEqual({ hi: 123 });

    expect(ngMocks.findInstance(JsonLocalStorageService).get).toHaveBeenCalledWith('keykey');
  });

  test(`saves`, async () => {
    await expect(firstValueFrom(instance.save$({ cache: { hoi: 321 }, version: 12 }))).resolves.toBe(true);

    expect(ngMocks.findInstance(JsonLocalStorageService).set).toHaveBeenCalledWith('keykey', {
      cache: { hoi: 321 },
      version: 12,
    });
  });

  describe('with version 0', () => {
    beforeEach(async () => {
      await MockBuilder()
        .provide(LocalStorageCacheService)
        .mock(JsonLocalStorageService, { get: vi.fn(() => null as never) })
        .mock(LocalStorageCacheKey, 'keykey')
        .mock(LocalStorageCacheVersion, 0);

      instance = TestBed.inject(LocalStorageCacheService);
    });

    test('keeps version 0', () => expect(instance.version()).toBe(0));
  });

  describe('when saving fails', () => {
    beforeEach(async () => {
      await MockBuilder()
        .provide(LocalStorageCacheService)
        .mock(JsonLocalStorageService, { set: vi.fn(() => false) })
        .mock(LocalStorageCacheKey, 'keykey');

      instance = TestBed.inject(LocalStorageCacheService);
    });

    test('save$ emits false', async () => {
      await expect(firstValueFrom(instance.save$({ cache: null, version: 1 }))).resolves.toBe(false);
    });
  });
});
