import { TestBed } from '@angular/core/testing';
import { MockBuilder } from 'ng-mocks';
import { JsonLocalStorageService } from './json-local-storage.service.js';

describe('JsonLocalStorageService', () => {
  let instance: JsonLocalStorageService;

  beforeEach(async () => {
    await MockBuilder();

    instance = TestBed.inject(JsonLocalStorageService);
  });

  test('creates instance', () => expect(instance).toBeTruthy());

  Object.entries({
    bool: true,
    nr: 123,
    str: 'text',
    array: [1, 2],
    object: { a: 1, b: { c: 2 } },
  }).forEach(([key, value]) => {
    describe(`with key ${key}`, () => {
      test('writes, reads, removes', () => {
        expect(instance.set(key, value)).toBe(true);
        expect(instance.get(key)).toStrictEqual(value);
        expect(instance.set(key, null)).toBe(true);
        expect(instance.get(key)).toBeNull();
      });
    });
  });

  describe('when writing fails', () => {
    beforeEach(() => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded');
      });
    });

    afterEach(() => vi.restoreAllMocks());

    test('set returns false instead of throwing', () => {
      expect(instance.set('broken', { a: 1 })).toBe(false);
    });
  });
});
