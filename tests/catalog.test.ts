import { beforeAll, describe, expect, it } from 'vitest';
import {
  archiveIdentifierSchema,
  archiveQuerySchema,
  tmdbDiscoverQuerySchema,
  youtubeCatalogQuerySchema,
  youtubeVideoIdSchema,
} from '../src/modules/catalog/catalog.schema.js';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

describe('Catalog schema validation', () => {
  it('accepts valid archive identifiers and rejects traversal attempts', () => {
    expect(archiveIdentifierSchema.safeParse('night_of_the_living_dead').success).toBe(true);
    expect(archiveIdentifierSchema.safeParse('Plan9FromOuterSpace-1959').success).toBe(true);
    expect(archiveIdentifierSchema.safeParse('../etc/passwd').success).toBe(false);
    expect(archiveIdentifierSchema.safeParse('bad/path').success).toBe(false);
  });

  it('applies defaults for archive and tmdb queries', () => {
    const a = archiveQuerySchema.parse({});
    expect(a.category).toBe('all');
    expect(a.page).toBe(1);
    expect(a.limit).toBe(24);

    const t = tmdbDiscoverQuerySchema.parse({});
    expect(t.category).toBe('trending');
    expect(t.page).toBe(1);

    const tVn = tmdbDiscoverQuerySchema.parse({ category: 'vietnam' });
    expect(tVn.category).toBe('vietnam');

    const y = youtubeCatalogQuerySchema.parse({});
    expect(y.region).toBe('all');
    expect(y.limit).toBe(12);
    expect(youtubeVideoIdSchema.safeParse('Lz8nvVp3MNE').success).toBe(true);
    expect(youtubeVideoIdSchema.safeParse('bad/id').success).toBe(false);
  });
});

describe('Catalog helper utilities', () => {
  let service: typeof import('../src/modules/catalog/catalog.service.js');

  beforeAll(async () => {
    service = await import('../src/modules/catalog/catalog.service.js');
  });

  it('strips HTML tags and entities cleanly', () => {
    expect(service.stripHtml('<p>Hello &amp; <b>World</b>&nbsp;!</p>')).toBe('Hello & World !');
    expect(service.stripHtml(['<div>Line 1</div>', '<span>Line 2</span>'])).toBe('Line 1 Line 2');
  });

  it('parses various runtime formats to seconds', () => {
    expect(service.parseRuntimeToSeconds('1:30:00')).toBe(5400);
    expect(service.parseRuntimeToSeconds('95 min')).toBe(5700);
    expect(service.parseRuntimeToSeconds('12:30')).toBe(750);
    expect(service.parseRuntimeToSeconds(4200)).toBe(4200);
  });

  it('picks the best non-512kb MP4 stream over sample or low-bitrate files', () => {
    const best = service.pickBestArchiveMp4([
      { name: 'movie_512kb.mp4', format: '512Kb MPEG4', size: 150_000_000, length: '5400' },
      { name: 'trailer_sample.mp4', format: 'MPEG4', size: 12_000_000, length: '90' },
      { name: 'movie_full.mp4', format: 'h.264', size: 650_000_000, length: '5400' },
      { name: 'poster.jpg', format: 'JPEG', size: 50_000 },
    ]);
    expect(best?.name).toBe('movie_full.mp4');
  });

  it('slugifies Vietnamese and English movie titles safely', () => {
    expect(service.slugifyTitle('Đêm Của Những Xác Sống (1968)', 'fallback-id')).toBe(
      'dem-cua-nhung-xac-song-1968',
    );
    expect(service.slugifyTitle('Night of the Living Dead!', 'fallback-id')).toBe(
      'night-of-the-living-dead',
    );
  });

  it('parses YouTube Atom RSS XML feeds, keeps full movies, and rejects clips/previews/shorts', () => {
    const xml = `
      <feed>
        <entry>
          <yt:videoId>AbCdEf12345</yt:videoId>
          <title>100 Degrees Below Zero | Full Sci-Fi Movie</title>
          <published>2026-05-01T10:00:00+00:00</published>
          <author><name>Movie Central</name></author>
          <media:description>Full-length feature film.</media:description>
        </entry>
        <entry>
          <yt:videoId>ZyXwVu98765</yt:videoId>
          <title>Clip ngắn #shorts</title>
          <published>2026-05-01T10:00:00+00:00</published>
        </entry>
        <entry>
          <yt:videoId>PqRsTu54321</yt:videoId>
          <title>Preview Tập 18[3] Official Trailer</title>
          <published>2026-05-01T10:00:00+00:00</published>
        </entry>
      </feed>
    `;
    const parsed = service.parseYoutubeAtomFeed(xml, {
      channelId: 'UCGBzBkV-MinlBvHBzZawfLQ',
      name: 'Movie Central',
      region: 'intl',
      tags: ['Quốc tế'],
      requireFullMovieTitle: true,
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      videoId: 'AbCdEf12345',
      title: '100 Degrees Below Zero | Full Sci-Fi Movie',
      releaseYear: 2026,
      channelTitle: 'Movie Central',
      region: 'intl',
    });
  });

  it('returns curated Vietnamese and International YouTube Full HD movies when API key is not set', async () => {
    const vn = await service.searchYoutubeMovies({ region: 'vn', limit: 10 });
    expect(vn.movies.length).toBeGreaterThanOrEqual(4);
    expect(vn.movies.every((m) => m.region === 'vn')).toBe(true);

    const intl = await service.searchYoutubeMovies({ region: 'intl', limit: 10 });
    expect(intl.movies.length).toBeGreaterThanOrEqual(5);
    expect(intl.movies.every((m) => m.region === 'intl')).toBe(true);
  });
});
