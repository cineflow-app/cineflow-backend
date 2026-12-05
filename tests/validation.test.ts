import { describe, it, expect } from 'vitest';
import { loginSchema, registerSchema } from '../src/modules/auth/auth.schema.js';
import { createMovieSchema, listMoviesQuerySchema } from '../src/modules/movies/movies.schema.js';

describe('Auth Zod schemas', () => {
  it('accepts strong password and normalizes email to lowercase', () => {
    const res = registerSchema.safeParse({
      email: '  Alice@Example.COM ',
      name: 'Alice Nguyen',
      password: 'StarLight2026',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe('alice@example.com');
    }
  });

  it('rejects weak passwords missing uppercase, lowercase, or digits', () => {
    expect(
      registerSchema.safeParse({ email: 'a@b.com', name: 'Alice', password: 'password123' }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: 'a@b.com', name: 'Alice', password: 'PASSWORD123' }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: 'a@b.com', name: 'Alice', password: 'PasswordOnly' }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: 'a@b.com', name: 'Alice', password: 'Short1A' }).success,
    ).toBe(false);
  });

  it('validates login input properly', () => {
    expect(loginSchema.safeParse({ email: 'not-an-email', password: '123' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'secret' }).success).toBe(true);
  });
});

describe('Movies Zod schemas', () => {
  const validMovie = {
    title: 'Starry Night',
    slug: 'starry-night',
    description: 'Một bộ phim ngắn tuyệt đẹp về bầu trời đêm và những vì sao.',
    releaseYear: 2025,
    durationSeconds: 720,
    posterUrl: 'https://example.com/poster.jpg',
    backdropUrl: 'https://example.com/backdrop.jpg',
    streamUrl: 'https://example.com/master.m3u8',
    rating: 8.5,
  };

  it('accepts valid movie creation payload including local /images/ paths', () => {
    expect(createMovieSchema.safeParse(validMovie).success).toBe(true);
    expect(
      createMovieSchema.safeParse({
        ...validMovie,
        posterUrl: '/images/posters/sintel.svg',
        backdropUrl: '/images/backdrops/sintel.svg',
      }).success,
    ).toBe(true);
  });

  it('rejects javascript:/data: XSS URLs and invalid slugs', () => {
    expect(
      createMovieSchema.safeParse({ ...validMovie, streamUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
    expect(
      createMovieSchema.safeParse({ ...validMovie, posterUrl: 'data:text/html,<script>1</script>' })
        .success,
    ).toBe(false);
    expect(
      createMovieSchema.safeParse({ ...validMovie, posterUrl: 'ftp://example.com/a.jpg' }).success,
    ).toBe(false);
    expect(
      createMovieSchema.safeParse({ ...validMovie, slug: 'Invalid Slug!' }).success,
    ).toBe(false);
  });

  it('clamps and validates movie list pagination params', () => {
    const ok = listMoviesQuerySchema.safeParse({ page: '2', limit: '25' });
    expect(ok.success).toBe(true);
    expect(listMoviesQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
    expect(listMoviesQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });
});
