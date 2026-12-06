import { z } from 'zod';

const safeHttpUrl = z
  .string()
  .trim()
  .url('URL không hợp lệ')
  .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
    message: 'Chỉ chấp nhận URL http:// hoặc https://',
  });

const safeMediaUrl = z
  .string()
  .trim()
  .refine(
    (u) =>
      u.startsWith('/images/') ||
      u.startsWith('/api/catalog/poster') ||
      ((u.startsWith('https://') || u.startsWith('http://')) &&
        (() => {
          try {
            new URL(u);
            return true;
          } catch {
            return false;
          }
        })()),
    { message: 'Chỉ chấp nhận URL http(s):// hoặc đường dẫn ảnh nội bộ' },
  );

export const listMoviesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  genre: z.string().trim().max(60).optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  yearFrom: z.coerce.number().int().min(1900).max(2100).optional(),
  yearTo: z.coerce.number().int().min(1900).max(2100).optional(),
  minRating: z.coerce.number().min(0).max(10).optional(),
  sort: z
    .enum([
      'featured',
      'rating',
      'rating_asc',
      'newest',
      'oldest',
      'duration_desc',
      'duration_asc',
      'title',
      'title_desc',
    ])
    .default('featured'),
  featured: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createMovieSchema = z.object({
  title: z.string().trim().min(1, 'Tên phim không được trống').max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang')
    .min(2)
    .max(120),
  description: z.string().trim().min(10, 'Mô tả cần ít nhất 10 ký tự').max(3000),
  releaseYear: z.coerce.number().int().min(1900).max(2100),
  durationSeconds: z.coerce.number().int().min(1).max(86400),
  posterUrl: safeMediaUrl,
  backdropUrl: safeMediaUrl,
  streamUrl: safeHttpUrl,
  trailerUrl: safeHttpUrl.optional().or(z.literal('')),
  rating: z.coerce.number().min(0).max(10).default(0),
  featured: z.boolean().default(false),
  isSeries: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  genreSlugs: z.array(z.string().trim().min(1)).default([]),
});

export const updateMovieSchema = createMovieSchema.partial();

export const createEpisodeSchema = z.object({
  seasonNumber: z.coerce.number().int().min(1).max(100).default(1),
  episodeNumber: z.coerce.number().int().min(1).max(2000),
  title: z.string().trim().min(1, 'Tên tập không được trống').max(200),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
  durationSeconds: z.coerce.number().int().min(1).max(86400).default(1200),
  streamUrl: safeHttpUrl,
  thumbnailUrl: safeMediaUrl.optional().or(z.literal('')),
});
