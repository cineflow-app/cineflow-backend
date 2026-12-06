import { beforeAll, describe, expect, it } from 'vitest';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

describe('CineFlow AI recommendation engine & security validation', () => {
  let aiService: typeof import('../src/modules/ai/ai.service.js');
  let app: Awaited<ReturnType<(typeof import('../src/app.js'))['buildApp']>>;

  beforeAll(async () => {
    aiService = await import('../src/modules/ai/ai.service.js');
    const { buildApp } = await import('../src/app.js');
    app = await buildApp();
  });

  const sampleCatalog = [
    {
      id: '1',
      slug: 'anime-vietsub-1',
      title: 'Chuyển Sinh Thành Quý Tộc Mùa 3 (Vietsub)',
      description: 'Anime phiêu lưu chuyển sinh',
      releaseYear: 2026,
      durationSeconds: 1440,
      posterUrl: '/p1.jpg',
      rating: 8.9,
      genres: [{ slug: 'anime', name: 'Anime' }],
    },
    {
      id: '2',
      slug: 'bo-gia',
      title: 'Bố Già (Full HD)',
      description: 'Phim gia đình Việt Nam hài hước cảm động',
      releaseYear: 2020,
      durationSeconds: 2880,
      posterUrl: '/p2.jpg',
      rating: 9.1,
      genres: [{ slug: 'phim-viet-nam', name: 'Phim Việt Nam' }],
    },
    {
      id: '3',
      slug: 'rendel-action',
      title: 'Rendel: Dark Vengeance',
      description: 'Siêu anh hùng hành động báo thù',
      releaseYear: 2024,
      durationSeconds: 6300,
      posterUrl: '/p3.jpg',
      rating: 8.4,
      genres: [{ slug: 'hanh-dong', name: 'Hành động' }],
    },
  ];

  it('ranks Anime first when user asks for Anime Vietsub', () => {
    const res = aiService.rankMoviesForPrompt('gợi ý anime vietsub hay', sampleCatalog, 3);
    expect(res.matchedLabel).toBe('Anime Vietsub');
    expect(res.recommendations[0]?.slug).toBe('anime-vietsub-1');
  });

  it('ranks Vietnamese movies first when user asks for Phim Việt Nam', () => {
    const res = aiService.rankMoviesForPrompt('phim việt nam hài gia đình', sampleCatalog, 3);
    expect(res.matchedLabel).toBe('Phim Việt Nam');
    expect(res.recommendations[0]?.slug).toBe('bo-gia');
  });

  it('rejects empty or oversized (>400 chars) AI chat payloads with 400 and sets security headers', async () => {
    const emptyRes = await app.inject({
      method: 'POST',
      url: '/api/ai/chat',
      payload: { message: '   ' },
    });
    expect(emptyRes.statusCode).toBe(400);
    expect(emptyRes.headers['x-content-type-options']).toBe('nosniff');
    expect(emptyRes.headers['x-frame-options']).toBe('SAMEORIGIN');

    const longRes = await app.inject({
      method: 'POST',
      url: '/api/ai/chat',
      payload: { message: 'a'.repeat(450) },
    });
    expect(longRes.statusCode).toBe(400);
  });
});
