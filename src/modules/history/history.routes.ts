import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middlewares/auth.js';

const updateHistorySchema = z.object({
  progressSeconds: z.coerce.number().int().min(0).max(86400),
  durationSeconds: z.coerce.number().int().min(1).max(86400),
});

export async function historyRoutes(app: FastifyInstance) {
  // Toàn bộ API lịch sử bắt buộc đăng nhập và luôn lấy userId từ JWT (chống IDOR)
  app.addHook('preHandler', requireAuth);

  // GET /api/history
  app.get('/', async (request, reply) => {
    const userId = request.authUser!.sub;
    const records = await prisma.watchHistory.findMany({
      where: { userId },
      orderBy: { lastWatchedAt: 'desc' },
      take: 50,
      include: {
        movie: {
          include: { genres: { include: { genre: true } } },
        },
      },
    });

    return reply.send({
      history: records.map((r) => ({
        id: r.id,
        movieId: r.movieId,
        progressSeconds: r.progressSeconds,
        durationSeconds: r.durationSeconds,
        completed: r.completed,
        lastWatchedAt: r.lastWatchedAt,
        movie: {
          ...r.movie,
          genres: r.movie.genres.map((g) => g.genre),
        },
      })),
    });
  });

  // PUT /api/history/episodes/:episodeId — Đồng bộ tiến độ từng tập lên PostgreSQL
  app.put<{ Params: { episodeId: string } }>('/episodes/:episodeId', async (request, reply) => {
    const parsed = updateHistorySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tiến độ tập phim không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const userId = request.authUser!.sub;
    const { episodeId } = request.params;
    const { progressSeconds, durationSeconds } = parsed.data;

    const episode = await prisma.episode.findUnique({
      where: { id: episodeId },
      select: { id: true, movieId: true },
    });
    if (!episode) {
      return reply.code(404).send({ error: 'NotFound', message: 'Tập phim không tồn tại.' });
    }

    const clampedProgress = Math.min(progressSeconds, durationSeconds);
    const completed = durationSeconds > 0 && clampedProgress / durationSeconds >= 0.9;
    const now = new Date();

    const [episodeRecord] = await prisma.$transaction([
      prisma.episodeProgress.upsert({
        where: { userId_episodeId: { userId, episodeId } },
        update: {
          progressSeconds: clampedProgress,
          durationSeconds,
          completed,
          lastWatchedAt: now,
        },
        create: {
          userId,
          movieId: episode.movieId,
          episodeId,
          progressSeconds: clampedProgress,
          durationSeconds,
          completed,
          lastWatchedAt: now,
        },
      }),
      // Đồng thời cập nhật watch_history của phim cha để hiện trong mục "Tiếp tục xem"
      prisma.watchHistory.upsert({
        where: { userId_movieId: { userId, movieId: episode.movieId } },
        update: {
          progressSeconds: clampedProgress,
          durationSeconds,
          completed,
          lastWatchedAt: now,
        },
        create: {
          userId,
          movieId: episode.movieId,
          progressSeconds: clampedProgress,
          durationSeconds,
          completed,
          lastWatchedAt: now,
        },
      }),
    ]);

    return reply.send({ episodeProgress: episodeRecord });
  });

  // PUT /api/history/:movieId
  app.put<{ Params: { movieId: string } }>('/:movieId', async (request, reply) => {
    const parsed = updateHistorySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tiến độ xem không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const userId = request.authUser!.sub;
    const { movieId } = request.params;
    const { progressSeconds, durationSeconds } = parsed.data;

    const movie = await prisma.movie.findUnique({ where: { id: movieId }, select: { id: true } });
    if (!movie) {
      return reply.code(404).send({ error: 'NotFound', message: 'Phim không tồn tại.' });
    }

    const clampedProgress = Math.min(progressSeconds, durationSeconds);
    const completed = durationSeconds > 0 && clampedProgress / durationSeconds >= 0.9;

    const record = await prisma.watchHistory.upsert({
      where: { userId_movieId: { userId, movieId } },
      update: {
        progressSeconds: clampedProgress,
        durationSeconds,
        completed,
        lastWatchedAt: new Date(),
      },
      create: {
        userId,
        movieId,
        progressSeconds: clampedProgress,
        durationSeconds,
        completed,
        lastWatchedAt: new Date(),
      },
    });

    return reply.send({ history: record });
  });

  // DELETE /api/history/:movieId
  app.delete<{ Params: { movieId: string } }>('/:movieId', async (request, reply) => {
    const userId = request.authUser!.sub;
    const { movieId } = request.params;

    await prisma.watchHistory.deleteMany({
      where: { userId, movieId },
    });

    return reply.send({ ok: true });
  });

  // DELETE /api/history
  app.delete('/', async (request, reply) => {
    const userId = request.authUser!.sub;
    await prisma.watchHistory.deleteMany({ where: { userId } });
    return reply.send({ ok: true });
  });
}
