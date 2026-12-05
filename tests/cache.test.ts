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

  it('coalesces concurrent cold requests into a single upstream fetch (singleflight)', async () => {
    const fetcher = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true };
    });

    const [a, b, c] = await Promise.all([
      apiCache.getOrFetch('swr:coalesce', fetcher, 5_000),
      apiCache.getOrFetch('swr:coalesce', fetcher, 5_000),
      apiCache.getOrFetch('swr:coalesce', fetcher, 5_000),
    ]);

    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(c).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('serves stale value immediately while revalidating in background (SWR)', async () => {
    vi.useFakeTimers();
    let count = 0;
    const fetcher = vi.fn(async () => {
      count += 1;
      return `v${count}`;
    });

    const first = await apiCache.getOrFetch('swr:key', fetcher, 1_000, 5_000);
    expect(first).toBe('v1');

    // Move into stale window (past freshUntil 1s, before staleUntil 6s)
    vi.advanceTimersByTime(1_500);
    const second = await apiCache.getOrFetch('swr:key', fetcher, 1_000, 5_000);
    expect(second).toBe('v1'); // Served instantly from stale cache

    await Promise.resolve();
    const third = await apiCache.getOrFetch('swr:key', fetcher, 1_000, 5_000);
    expect(third).toBe('v2'); // Updated in background
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
