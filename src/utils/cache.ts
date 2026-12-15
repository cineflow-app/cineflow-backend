interface CacheEntry<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

class HybridCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries = 500;

  private get upstashConfig(): { url: string; token: string } | null {
    const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
    const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
    if (!url || !token) return null;
    return { url: url.replace(/\/$/, ''), token };
  }

  get backendName(): 'upstash-redis' | 'memory' {
    return this.upstashConfig ? 'upstash-redis' : 'memory';
  }

  private async redisGet<T>(key: string): Promise<T | null> {
    const cfg = this.upstashConfig;
    if (!cfg) return null;
    try {
      const res = await fetch(`${cfg.url}/get/${encodeURIComponent(`cf:${key}`)}`, {
        headers: { Authorization: `Bearer ${cfg.token}` },
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { result?: string | null };
      if (!body.result) return null;
      return JSON.parse(body.result) as T;
    } catch {
      return null;
    }
  }

  private async redisSet(key: string, value: unknown, ttlMs: number): Promise<void> {
    const cfg = this.upstashConfig;
    if (!cfg) return;
    const ttlSec = Math.max(1, Math.ceil(ttlMs / 1000));
    try {
      await fetch(`${cfg.url}/set/${encodeURIComponent(`cf:${key}`)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([JSON.stringify(value), 'EX', ttlSec]),
        signal: AbortSignal.timeout(1500),
      });
    } catch {
      // Non-blocking L2 cache write
    }
  }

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
    void this.redisSet(key, value, ttlMs + staleTtlMs);
  }

  /**
   * L1 Memory (Stale-While-Revalidate + Singleflight) + optional L2 Upstash Redis REST:
   * - Fresh L1 hit: returns in <1ms.
   * - Stale L1 hit: returns stale immediately and refreshes in background.
   * - Cold miss: checks L2 Upstash Redis (if configured) before invoking upstream fetcher.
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

    // Check L2 Upstash Redis on cold L1 miss
    const redisHit = await this.redisGet<T>(key);
    if (redisHit !== null) {
      this.set(key, redisHit, ttlMs, staleTtlMs);
      return redisHit;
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

export const apiCache = new HybridCache();
