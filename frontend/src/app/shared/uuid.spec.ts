import { uuid } from './uuid.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('uuid', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns a v4 UUID', () => {
    expect(uuid()).toMatch(UUID_V4);
  });

  it('returns distinct values', () => {
    expect(uuid()).not.toBe(uuid());
  });

  it('falls back to getRandomValues when randomUUID is unavailable', () => {
    // Simulate a non-secure context: no crypto.randomUUID, only getRandomValues.
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal('crypto', { getRandomValues });
    expect(uuid()).toMatch(UUID_V4);
  });
});
