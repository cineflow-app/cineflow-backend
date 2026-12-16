import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createPlaylistSchema, updatePlaylistSchema } from '../src/modules/playlists/playlists.schema.js';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Playlists Zod schemas & HTTP auth guards', () => {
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

  it('validates create and update playlist schemas', () => {
    expect(createPlaylistSchema.safeParse({ title: 'A' }).success).toBe(false);
    expect(
      createPlaylistSchema.safeParse({
        title: 'Anime chữa lành cuối tuần',
        description: 'Tuyển chọn anime nhẹ nhàng',
        isPublic: true,
      }).success,
    ).toBe(true);
    expect(updatePlaylistSchema.safeParse({ isPublic: false }).success).toBe(true);
  });

  it('rejects unauthenticated access to protected playlist endpoints with 401', async () => {
    const mineRes = await app.inject({ method: 'GET', url: '/api/playlists/mine' });
    expect(mineRes.statusCode).toBe(401);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/playlists',
      payload: { title: 'My List' },
    });
    expect(createRes.statusCode).toBe(401);
  });

  it('returns 400 ValidationError when creating a playlist with invalid title', async () => {
    const token = signAccessToken({ sub: 'u1', email: 'u1@example.com', role: 'USER' });
    const res = await app.inject({
      method: 'POST',
      url: '/api/playlists',
      headers: { authorization: `Bearer ${token}` },
      payload: { title: 'x' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('ValidationError');
  });
});
