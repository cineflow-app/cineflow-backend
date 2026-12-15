import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('HTTP security, RBAC & route guards', () => {
  let app: FastifyInstance;
  let signAccessToken: typeof import('../src/utils/security.js').signAccessToken;

  beforeAll(async () => {
    const appMod = await import('../src/app.js');
    const secMod = await import('../src/utils/security.js');
    signAccessToken = secMod.signAccessToken;
    app = await appMod.buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('sets Helmet security headers on responses', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('rejects unauthenticated access to protected user endpoints', async () => {
    const endpoints = [
      { method: 'GET' as const, url: '/api/auth/me' },
      { method: 'GET' as const, url: '/api/history' },
      { method: 'PUT' as const, url: '/api/history/movie_1' },
      { method: 'GET' as const, url: '/api/watchlist' },
      { method: 'POST' as const, url: '/api/watchlist/movie_1' },
    ];

    for (const ep of endpoints) {
      const res = await app.inject({ method: ep.method, url: ep.url });
      expect(res.statusCode).toBe(401);
    }
  });

  it('enforces RBAC: rejects normal USER on Admin-only POST /api/movies with 403', async () => {
    const userToken = signAccessToken({
      sub: 'user_regular',
      email: 'user@example.com',
      role: 'USER',
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/movies',
      headers: {
        authorization: `Bearer ${userToken}`,
      },
      payload: {
        title: 'Unauthorized Movie',
        slug: 'unauthorized-movie',
      },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('Forbidden');
  });

  it('returns 400 ValidationError for invalid registration payload', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'bad-email',
        name: 'A',
        password: 'weak',
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('ValidationError');
  });

  it('blocks disallowed CORS origins', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/auth/logout',
      headers: {
        origin: 'https://evil-site.example',
        'access-control-request-method': 'POST',
      },
    });

    expect(res.statusCode).toBeLessThan(500);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects tampered/invalid Bearer JWT with 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: 'Bearer forged.jwt.token' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('enforces RBAC 403 for USER on Admin PATCH and DELETE /api/movies/:id', async () => {
    const userToken = signAccessToken({
      sub: 'user_regular',
      email: 'user@example.com',
      role: 'USER',
    });

    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/movies/movie_1',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { title: 'Hacked Title' },
    });
    expect(patchRes.statusCode).toBe(403);

    const delRes = await app.inject({
      method: 'DELETE',
      url: '/api/movies/movie_1',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(delRes.statusCode).toBe(403);
  });

  it('rejects invalid query pagination limit on GET /api/movies with 400', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/movies?limit=999',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('ValidationError');
  });

  it('rejects negative or invalid watch history progress payload with 400', async () => {
    const userToken = signAccessToken({
      sub: 'user_regular',
      email: 'user@example.com',
      role: 'USER',
    });
    const res = await app.inject({
      method: 'PUT',
      url: '/api/history/movie_1',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { progressSeconds: -10, durationSeconds: 0 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('ValidationError');

    const epUnauth = await app.inject({
      method: 'PUT',
      url: '/api/history/episodes/ep_1',
      payload: { progressSeconds: 30, durationSeconds: 1200 },
    });
    expect(epUnauth.statusCode).toBe(401);

    const epInvalid = await app.inject({
      method: 'PUT',
      url: '/api/history/episodes/ep_1',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { progressSeconds: -5, durationSeconds: 0 },
    });
    expect(epInvalid.statusCode).toBe(400);
  });
});
