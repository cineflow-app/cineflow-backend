interface CacheEntry<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

class MemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries = 500;

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.freshUntil) {
      if (Date.now() > entry.staleUntil) {
        this.store.delete(key);
      }
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number, staleTtlMs = 0): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const now = Date.now();
    this.store.set(key, {
      value,
      freshUntil: now + ttlMs,
      staleUntil: now + ttlMs + Math.max(0, staleTtlMs),
    });
  }

  /**
   * Stale-While-Revalidate + Singleflight request coalescing:
   * - Fresh hit: returns immediately (<1ms).
   * - Stale hit: returns stale value immediately and refreshes in background (1 upstream call).
   * - Cold miss: coalesces concurrent callers into 1 upstream fetch.
   */
  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlMs: number,
    staleTtlMs = ttlMs * 3,
  ): Promise<T> {
    const now = Date.now();
    const entry = this.store.get(key);

    if (entry && now <= entry.freshUntil) {
      return entry.value as T;
    }

    const triggerRefresh = (): Promise<T> => {
      const existing = this.inflight.get(key) as Promise<T> | undefined;
      if (existing) return existing;

      const promise = fetcher()
        .then((val) => {
          this.set(key, val, ttlMs, staleTtlMs);
          return val;
        })
        .finally(() => {
          this.inflight.delete(key);
        });

      this.inflight.set(key, promise);
      return promise;
    };

    if (entry && now <= entry.staleUntil) {
      void triggerRefresh().catch(() => {});
      return entry.value as T;
    }

    return triggerRefresh();
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }
}

export const apiCache = new MemoryCache();
