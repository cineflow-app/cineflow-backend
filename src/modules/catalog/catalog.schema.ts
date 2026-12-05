import { z } from 'zod';

export const archiveQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z
    .enum(['all', 'classic', 'action', 'scifi', 'horror', 'animation', 'comedy', 'documentary'])
    .default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(24),
});

export const bulkSyncArchiveSchema = z.object({
  category: z
    .enum(['all', 'classic', 'action', 'scifi', 'horror', 'animation', 'comedy', 'documentary'])
    .default('classic'),
  count: z.coerce.number().int().min(1).max(40).default(20),
});

export const archiveIdentifierSchema = z
  .string()
  .trim()
  .min(2)
  .max(180)
  .regex(/^[A-Za-z0-9._-]+$/, 'Mã phim Internet Archive không hợp lệ');

export const importArchiveMovieSchema = z.object({
  identifier: archiveIdentifierSchema,
  featured: z.boolean().default(false),
  genreSlugs: z.array(z.string().trim().min(1)).default([]),
});

export const tmdbDiscoverQuerySchema = z.object({
  category: z
    .enum(['trending', 'popular', 'top_rated', 'now_playing', 'upcoming'])
    .default('trending'),
  q: z.string().trim().max(120).optional(),
  genreId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(50).default(1),
});

export const tmdbIdSchema = z.coerce.number().int().positive();
