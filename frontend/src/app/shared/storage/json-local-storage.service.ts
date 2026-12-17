import { Service } from '@angular/core';

/** Values are always written and read as stringified JSON. */
@Service()
export class JsonLocalStorageService {
  /** `localStorage` if available, in-memory fallback otherwise (e.g. SSR). */
  private readonly realStorage: Storage | null = typeof localStorage === 'object' ? localStorage : null;
  private readonly fallback: Record<string, string | null> = {};

  /** Reads value of `key`. */
  get<T>(key: string) {
    const value = this.read(key);
    try {
      return value === undefined || value === null ? null : (JSON.parse(value) as T);
    } catch (ex) {
      console.warn(`Failed to parse key "${key}" value= ${value}`, ex);
      return null;
    }
  }

  /** Writes `key:value` (`null` and `undefined` removes stored `key`). Returns `false` if the write fails. */
  set<T>(key: string, value: T | undefined | null): boolean {
    if (!key.length) {
      return false;
    }

    if (value === undefined || value === null) {
      return this.remove(key);
    }

    try {
      return this.write(key, JSON.stringify(value));
    } catch (ex) {
      console.warn(`Failed to write key "${key}"`, ex);
      return false;
    }
  }

  private readonly read = (key: string) =>
    this.realStorage === null ? this.fallback[key] : this.realStorage.getItem(key);

  private readonly remove = (key: string): boolean => {
    try {
      if (this.realStorage === null) {
        delete this.fallback[key];
      } else {
        this.realStorage.removeItem(key);
      }
      return true;
    } catch (ex) {
      console.warn(`Failed to remove key "${key}"`, ex);
      return false;
    }
  };

  private readonly write = (key: string, value: string): boolean => {
    if (this.realStorage === null) {
      this.fallback[key] = value;
    } else {
      this.realStorage.setItem(key, value);
    }
    return true;
  };
}
