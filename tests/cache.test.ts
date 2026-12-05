import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiCache } from '../src/utils/cache.js';

describe('Backend MemoryCache', () => {
  afterEach(() => {
    vi.useRealTimers();
    apiCache.invalidatePrefix('');
  });

  it('stores and retrieves cached values before TTL expires', () => {
    apiCache.set('movies:list:1', { total: 4 }, 5_000);
    expect(apiCache.get('movies:list:1')).toEqual({ total: 4 });
  });

  it('expires entries automatically after TTL', () => {
    vi.useFakeTimers();
    apiCache.set('movies:ttl', 'ok', 1_000);
    expect(apiCache.get('movies:ttl')).toBe('ok');
    vi.advanceTimersByTime(1_001);
    expect(apiCache.get('movies:ttl')).toBeNull();
  });

  it('invalidates only matching key prefixes', () => {
    apiCache.set('movies:a', 1, 10_000);
    apiCache.set('movies:b', 2, 10_000);
    apiCache.set('genres:all', 3, 10_000);

    apiCache.invalidatePrefix('movies:');
    expect(apiCache.get('movies:a')).toBeNull();
    expect(apiCache.get('movies:b')).toBeNull();
    expect(apiCache.get('genres:all')).toBe(3);
  });
});
