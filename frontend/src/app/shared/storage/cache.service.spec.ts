import { TestBed } from '@angular/core/testing';
import { MockBuilder } from 'ng-mocks';
import { firstValueFrom, of, Subject } from 'rxjs';
import {
  CachedMapVersion,
  CacheService,
  CacheStorage,
  CacheStoragePart,
  CacheValue,
  CacheValuePart,
} from './cache.service.js';

describe('CacheService', () => {
  let instance: CacheService;

  const storage: CacheStorage = {
    name: () => 'storage',
    load$: () => of<CachedMapVersion>({ cache: { 'cache-value': 'stored-value' }, version: 2 }),
    version: () => 13,
    save$: vi.fn(() => of(true)),
  };

  const mockValue$ = new Subject<string>();
  const cachedValue: CacheValue<string> = {
    get$: () => mockValue$,
    name: () => 'cache-value',
    set: vi.fn(),
    canLoad: vi.fn(() => true),
    canSave: vi.fn(() => true),
  };

  beforeEach(async () => {
    await MockBuilder()
      .provide(CacheService)
      .provide({ provide: CacheStoragePart, multi: true, useValue: storage })
      .provide({ provide: CacheValuePart, multi: true, useValue: cachedValue });

    instance = TestBed.inject(CacheService);
  });

  afterAll(() => {
    mockValue$.complete();
  });

  test('creates instance', () => expect(instance).toBeTruthy());

  test('becomes ready', async () => await expect(firstValueFrom(instance.ready$)).resolves.toBe(true));

  test(`checks value readable`, () => expect(cachedValue.canLoad).toHaveBeenCalledWith('storage', 2));

  test(`inits value`, () => expect(cachedValue.set).toHaveBeenCalledWith('stored-value', 'storage', 2));

  describe(`when value changes`, () => {
    beforeEach(() => {
      vi.useFakeTimers();
      mockValue$.next('new-value');
      vi.advanceTimersByTime(0);
    });

    afterEach(() => vi.useRealTimers());

    test(`checks value writable`, () => expect(cachedValue.canSave).toHaveBeenCalledWith('storage'));

    test(`caches value`, () =>
      expect(storage.save$).toHaveBeenCalledWith({ cache: { 'cache-value': 'new-value' }, version: 13 }));
  });

  describe(`with version 0 storage`, () => {
    beforeEach(async () => {
      await MockBuilder()
        .provide(CacheService)
        .provide({
          provide: CacheStoragePart,
          multi: true,
          useValue: {
            name: () => 'storage',
            load$: () => of<CachedMapVersion>({ cache: { 'cache-value': 'stored-value' }, version: 0 }),
            version: () => 13,
            save$: vi.fn(() => of(true)),
          },
        })
        .provide({ provide: CacheValuePart, multi: true, useValue: cachedValue });

      instance = TestBed.inject(CacheService);
    });

    test(`checks value readable with version 0`, () => expect(cachedValue.canLoad).toHaveBeenCalledWith('storage', 0));
    test(`inits value with version 0`, () =>
      expect(cachedValue.set).toHaveBeenCalledWith('stored-value', 'storage', 0));
  });
});
