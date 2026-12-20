import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Reviews Pagination, Admin Moderation & Stream Checker RBAC', () => {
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

  it('rejects unauthenticated and non-admin access to admin review moderation endpoints', async () => {
    const anonList = await app.inject({ method: 'GET', url: '/api/reviews/admin/list' });
    expect(anonList.statusCode).toBe(401);

    const userToken = signAccessToken({ sub: 'u1', email: 'user@example.com', role: 'USER' });

    const userList = await app.inject({
      method: 'GET',
      url: '/api/reviews/admin/list',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(userList.statusCode).toBe(403);

    const userModerate = await app.inject({
      method: 'PATCH',
      url: '/api/reviews/admin/rev-1/moderate',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { isHidden: true },
    });
    expect(userModerate.statusCode).toBe(403);
  });

  it('validates moderation payload and query parameters for Admin', async () => {
    const adminToken = signAccessToken({ sub: 'a1', email: 'admin@example.com', role: 'ADMIN' });

    const badQuery = await app.inject({
      method: 'GET',
      url: '/api/reviews/admin/list?status=invalid',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(badQuery.statusCode).toBe(400);
    expect(badQuery.json().error).toBe('ValidationError');

    const badPayload = await app.inject({
      method: 'PATCH',
      url: '/api/reviews/admin/rev-1/moderate',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { isHidden: 'yes-please' },
    });
    expect(badPayload.statusCode).toBe(400);
    expect(badPayload.json().error).toBe('ValidationError');
  });

  it('validates public review pagination/sort query parameters', async () => {
    const badSort = await app.inject({
      method: 'GET',
      url: '/api/reviews/movie-123?sort=hacked',
    });
    expect(badSort.statusCode).toBe(400);
    expect(badSort.json().error).toBe('ValidationError');
  });

  it('protects admin stream health checker endpoints with RBAC and batch limits', async () => {
    const anonBatch = await app.inject({ method: 'POST', url: '/api/movies/admin/check-streams' });
    expect(anonBatch.statusCode).toBe(401);

    const userToken = signAccessToken({ sub: 'u1', email: 'user@example.com', role: 'USER' });
    const userBatch = await app.inject({
      method: 'POST',
      url: '/api/movies/admin/check-streams',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(userBatch.statusCode).toBe(403);

    const adminToken = signAccessToken({ sub: 'a1', email: 'admin@example.com', role: 'ADMIN' });
    const oversizedBatch = await app.inject({
      method: 'POST',
      url: '/api/movies/admin/check-streams',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { limit: 100 },
    });
    expect(oversizedBatch.statusCode).toBe(400);
    expect(oversizedBatch.json().error).toBe('ValidationError');
  });
});
