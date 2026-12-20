import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  computeEffectivePlaybackTime,
  createPartySchema,
  sendPartyMessageSchema,
  syncPartySchema,
} from '../src/modules/watch-party/watch-party.schema.js';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Watch Party schemas, drift compensation & HTTP auth guards', () => {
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

  it('validates create, sync, and message schemas strictly', () => {
    expect(createPartySchema.safeParse({ movieId: '' }).success).toBe(false);
    expect(
      createPartySchema.safeParse({ movieId: 'mov_1', title: 'Đêm Anime cuối tuần' }).success,
    ).toBe(true);

    expect(syncPartySchema.safeParse({ isPlaying: true, playbackTime: -10 }).success).toBe(false);
    expect(syncPartySchema.safeParse({ isPlaying: true, playbackTime: 125.5 }).success).toBe(true);

    expect(sendPartyMessageSchema.safeParse({ content: '   ' }).success).toBe(false);
    expect(sendPartyMessageSchema.safeParse({ content: '🔥', kind: 'REACTION' }).success).toBe(
      true,
    );
  });

  it('computes drift-compensated playback time when playing and keeps exact time when paused', () => {
    const syncedAt = new Date('2026-12-20T05:00:00.000Z');
    const fiveSecondsLater = syncedAt.getTime() + 5000;

    expect(
      computeEffectivePlaybackTime(
        { isPlaying: false, playbackTime: 42.5, lastSyncedAt: syncedAt },
        fiveSecondsLater,
      ),
    ).toBe(42.5);

    expect(
      computeEffectivePlaybackTime(
        { isPlaying: true, playbackTime: 42.5, lastSyncedAt: syncedAt },
        fiveSecondsLater,
      ),
    ).toBe(47.5);
  });

  it('rejects unauthenticated access to protected Watch Party endpoints with 401', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/watch-party',
      payload: { movieId: 'mov_1' },
    });
    expect(createRes.statusCode).toBe(401);

    const syncRes = await app.inject({
      method: 'PATCH',
      url: '/api/watch-party/CF-TEST/sync',
      payload: { isPlaying: true, playbackTime: 10 },
    });
    expect(syncRes.statusCode).toBe(401);

    const msgRes = await app.inject({
      method: 'POST',
      url: '/api/watch-party/CF-TEST/messages',
      payload: { content: 'Xin chào' },
    });
    expect(msgRes.statusCode).toBe(401);

    const delRes = await app.inject({
      method: 'DELETE',
      url: '/api/watch-party/CF-TEST',
    });
    expect(delRes.statusCode).toBe(401);
  });

  it('returns 400 ValidationError for malformed authenticated Watch Party payloads', async () => {
    const token = signAccessToken({ sub: 'u1', email: 'u1@example.com', role: 'USER' });

    const badCreate = await app.inject({
      method: 'POST',
      url: '/api/watch-party',
      headers: { authorization: `Bearer ${token}` },
      payload: { movieId: '' },
    });
    expect(badCreate.statusCode).toBe(400);
    expect(badCreate.json().error).toBe('ValidationError');

    const badSync = await app.inject({
      method: 'PATCH',
      url: '/api/watch-party/CF-TEST/sync',
      headers: { authorization: `Bearer ${token}` },
      payload: { isPlaying: true, playbackTime: -5 },
    });
    expect(badSync.statusCode).toBe(400);
    expect(badSync.json().error).toBe('ValidationError');

    const badMsg = await app.inject({
      method: 'POST',
      url: '/api/watch-party/CF-TEST/messages',
      headers: { authorization: `Bearer ${token}` },
      payload: { content: '', kind: 'CHAT' },
    });
    expect(badMsg.statusCode).toBe(400);
    expect(badMsg.json().error).toBe('ValidationError');
  });
});
