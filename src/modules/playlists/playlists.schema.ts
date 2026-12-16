import { z } from 'zod';

export const createPlaylistSchema = z.object({
  title: z.string().trim().min(2, 'Tên bộ sưu tập cần ít nhất 2 ký tự').max(100),
  description: z.string().trim().max(400).optional().default(''),
  isPublic: z.boolean().optional().default(true),
});

export const updatePlaylistSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(400).optional(),
  isPublic: z.boolean().optional(),
});

export const addPlaylistMovieSchema = z.object({
  movieId: z.string().trim().min(1, 'Thiếu movieId'),
});
