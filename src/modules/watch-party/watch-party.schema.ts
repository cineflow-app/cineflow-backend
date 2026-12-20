import { z } from 'zod';

export const createPartySchema = z.object({
  movieId: z.string().trim().min(1, 'Vui lòng chọn phim'),
  episodeId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(2, 'Tên phòng tối thiểu 2 ký tự').max(80, 'Tên phòng tối đa 80 ký tự').optional(),
});

export const syncPartySchema = z.object({
  isPlaying: z.boolean(),
  playbackTime: z.coerce
    .number()
    .finite()
    .min(0, 'Thời điểm phát không hợp lệ')
    .max(86_400, 'Thời điểm phát vượt giới hạn'),
  episodeId: z.string().trim().min(1).nullable().optional(),
  announce: z.string().trim().max(120).optional(),
});

export const sendPartyMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Tin nhắn không được để trống')
    .max(400, 'Tin nhắn tối đa 400 ký tự'),
  kind: z.enum(['CHAT', 'REACTION']).default('CHAT'),
});

export function computeEffectivePlaybackTime(
  room: { isPlaying: boolean; playbackTime: number; lastSyncedAt: Date },
  nowMs = Date.now(),
): number {
  const base = Number.isFinite(room.playbackTime) ? Math.max(0, room.playbackTime) : 0;
  if (!room.isPlaying) return Number(base.toFixed(2));
  const elapsedSec = Math.max(0, (nowMs - room.lastSyncedAt.getTime()) / 1000);
  return Number((base + elapsedSec).toFixed(2));
}
