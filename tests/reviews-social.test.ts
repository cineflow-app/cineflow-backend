import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { signAccessToken } from '../src/utils/security.js';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Social Reviews — Likes & Threaded Replies Security', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const appMod = await import('../src/app.js');
    app = await appMod.buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication on review like, reply create, and reply delete endpoints', async () => {
    const anonLike = await app.inject({ method: 'POST', url: '/api/reviews/rev_123/like' });
    expect(anonLike.statusCode).toBe(401);

    const anonReply = await app.inject({
      method: 'POST',
      url: '/api/reviews/rev_123/replies',
      payload: { content: 'Phim hay quá!' },
    });
    expect(anonReply.statusCode).toBe(401);

    const anonDelete = await app.inject({ method: 'DELETE', url: '/api/reviews/replies/rep_123' });
    expect(anonDelete.statusCode).toBe(401);
  });

  it('validates reply payload length strictly (rejects empty/too short/too long with 400)', async () => {
    const userToken = signAccessToken({ sub: 'u_social', email: 'social@test.local', role: 'USER' });

    const tooShort = await app.inject({
      method: 'POST',
      url: '/api/reviews/rev_123/replies',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { content: 'a' },
    });
    expect(tooShort.statusCode).toBe(400);
    expect(tooShort.json().error).toBe('ValidationError');

    const tooLong = await app.inject({
      method: 'POST',
      url: '/api/reviews/rev_123/replies',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { content: 'x'.repeat(501) },
    });
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.json().error).toBe('ValidationError');
  });
});
