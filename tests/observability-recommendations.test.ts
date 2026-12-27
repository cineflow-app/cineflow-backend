import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  forwardErrorToSentry,
  isCronAuthorized,
  parseSentryDsn,
} from '../src/utils/observability.js';
import {
  buildTasteSignals,
  scorePersonalizedMovies,
} from '../src/modules/movies/recommendations.js';
import { signAccessToken } from '../src/utils/security.js';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Observability, Cron Security, Sentry Envelope & Personalized Recommendations', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const appMod = await import('../src/app.js');
    app = await appMod.buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('parses valid Sentry DSNs and rejects malformed ones cleanly', () => {
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn('not-a-url')).toBeNull();
    expect(parseSentryDsn('https://publickey@o12345.ingest.sentry.io/notnumeric')).toBeNull();

    const parsed = parseSentryDsn('https://abc123key@o999.ingest.us.sentry.io/450123456');
    expect(parsed).toEqual({
      envelopeUrl: 'https://o999.ingest.us.sentry.io/api/450123456/envelope/',
      publicKey: 'abc123key',
      projectId: '450123456',
    });
  });

  it('validates Vercel Cron Authorization Bearer tokens in constant time', () => {
    expect(isCronAuthorized(undefined, 'super-secret-cron')).toBe(false);
    expect(isCronAuthorized('Basic super-secret-cron', 'super-secret-cron')).toBe(false);
    expect(isCronAuthorized('Bearer wrong-secret', 'super-secret-cron')).toBe(false);
    expect(isCronAuthorized('Bearer super-secret-cron', '')).toBe(false);
    expect(isCronAuthorized('Bearer super-secret-cron', 'super-secret-cron')).toBe(true);
  });

  it('forwards error events to Sentry Envelope endpoint when DSN is configured', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const ok = await forwardErrorToSentry(
      { source: 'api', message: 'Test 500 error', meta: { route: '/api/test' } },
      'https://key123@o1.ingest.sentry.io/12345',
      mockFetch as unknown as typeof fetch,
    );
    expect(ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://o1.ingest.sentry.io/api/12345/envelope/');
    expect(init.method).toBe('POST');
  });

  it('ranks personalized movie recommendations by user genre affinity and excludes watched titles', () => {
    const signals = buildTasteSignals({
      history: [
        {
          movieId: 'm-watched',
          completed: true,
          genres: [
            { slug: 'anime', name: 'Anime' },
            { slug: 'action', name: 'Hành động' },
          ],
        },
      ],
      watchlist: [{ movieId: 'm-wl', genres: [{ slug: 'anime', name: 'Anime' }] }],
      reviews: [
        { movieId: 'm-watched', rating: 5, genres: [{ slug: 'anime', name: 'Anime' }] },
      ],
    });

    const candidates = [
      {
        id: 'm-watched',
        rating: 9.8,
        viewCount: 500,
        featured: true,
        genres: [{ slug: 'anime', name: 'Anime' }],
      },
      {
        id: 'm-comedy',
        rating: 8.5,
        viewCount: 100,
        featured: false,
        genres: [{ slug: 'comedy', name: 'Hài hước' }],
      },
      {
        id: 'm-anime-new',
        rating: 8.2,
        viewCount: 50,
        featured: false,
        genres: [
          { slug: 'anime', name: 'Anime' },
          { slug: 'action', name: 'Hành động' },
        ],
      },
      {
        id: 'm-drama',
        rating: 8.4,
        viewCount: 80,
        featured: false,
        genres: [{ slug: 'drama', name: 'Tâm lý' }],
      },
      {
        id: 'm-action',
        rating: 8.0,
        viewCount: 30,
        featured: false,
        genres: [{ slug: 'action', name: 'Hành động' }],
      },
    ];

    const res = scorePersonalizedMovies(candidates, signals, 3);
    expect(res.personalized).toBe(true);
    expect(res.topGenres[0]).toBe('Anime');
    expect(res.movies.map((m) => m.id)).not.toContain('m-watched');
    expect(res.movies[0].id).toBe('m-anime-new');
  });

  it('enforces authentication and RBAC on Cron, Observability, Recommendations and Stats routes', async () => {
    const anonCron = await app.inject({ method: 'GET', url: '/api/cron/stream-health' });
    expect(anonCron.statusCode).toBe(401);

    const anonObs = await app.inject({ method: 'GET', url: '/api/observability/summary' });
    expect(anonObs.statusCode).toBe(401);

    const anonRec = await app.inject({ method: 'GET', url: '/api/movies/recommendations' });
    expect(anonRec.statusCode).toBe(401);

    const anonStats = await app.inject({ method: 'GET', url: '/api/auth/stats' });
    expect(anonStats.statusCode).toBe(401);

    const userToken = signAccessToken({ sub: 'u_normal', email: 'u@test.local', role: 'USER' });
    const userObs = await app.inject({
      method: 'GET',
      url: '/api/observability/summary',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(userObs.statusCode).toBe(403);

    const userCron = await app.inject({
      method: 'GET',
      url: '/api/cron/stream-health',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(userCron.statusCode).toBe(401);
  });
});
