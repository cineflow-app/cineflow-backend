import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAdmin, requireAuth } from '../../middlewares/auth.js';
import { apiCache } from '../../utils/cache.js';

const upsertReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Điểm từ 1 đến 10').max(10, 'Điểm từ 1 đến 10'),
  comment: z
    .string()
    .trim()
    .min(3, 'Bình luận cần ít nhất 3 ký tự')
    .max(1000, 'Bình luận tối đa 1000 ký tự'),
});

async function recalculateMovieRating(movieId: string) {
  const agg = await prisma.review.aggregate({
    where: { movieId },
    _avg: { rating: true },
    _count: { id: true },
  });
  if (agg._count.id > 0 && agg._avg.rating !== null) {
    await prisma.movie.update({
      where: { id: movieId },
      data: { rating: Number(agg._avg.rating.toFixed(1)) },
    });
    apiCache.invalidatePrefix('movies:');
  }
}

export async function reviewsRoutes(app: FastifyInstance) {
  // GET /api/reviews/:movieId — Danh sách đánh giá & bình luận của phim
  app.get<{ Params: { movieId: string } }>('/:movieId', async (request, reply) => {
    const { movieId } = request.params;
    const reviews = await prisma.review.findMany({
      where: { movieId },
      include: {
        user: { select: { id: true, name: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const total = reviews.length;
    const averageRating =
      total > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1))
        : null;

    return reply.send({ reviews, total, averageRating });
  });

  // PUT /api/reviews/:movieId — Gửi hoặc cập nhật đánh giá của bản thân
  app.put<{ Params: { movieId: string } }>(
    '/:movieId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = upsertReviewSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Nội dung đánh giá không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { movieId } = request.params;
      const movie = await prisma.movie.findUnique({ where: { id: movieId }, select: { id: true } });
      if (!movie) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phim.' });
      }

      const review = await prisma.review.upsert({
        where: {
          userId_movieId: { userId: request.authUser!.sub, movieId },
        },
        update: {
          rating: parsed.data.rating,
          comment: parsed.data.comment,
        },
        create: {
          userId: request.authUser!.sub,
          movieId,
          rating: parsed.data.rating,
          comment: parsed.data.comment,
        },
        include: {
          user: { select: { id: true, name: true, role: true } },
        },
      });

      await recalculateMovieRating(movieId);
      return reply.send({ review });
    },
  );

  // DELETE /api/reviews/:movieId — Xóa đánh giá của chính mình
  app.delete<{ Params: { movieId: string } }>(
    '/:movieId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { movieId } = request.params;
      await prisma.review.deleteMany({
        where: { userId: request.authUser!.sub, movieId },
      });
      await recalculateMovieRating(movieId);
      return reply.send({ ok: true });
    },
  );

  // DELETE /api/reviews/admin/:reviewId — Admin xóa bình luận vi phạm
  app.delete<{ Params: { reviewId: string } }>(
    '/admin/:reviewId',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const existing = await prisma.review.findUnique({ where: { id: request.params.reviewId } });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy đánh giá.' });
      }
      await prisma.review.delete({ where: { id: existing.id } });
      await recalculateMovieRating(existing.movieId);
      return reply.send({ ok: true });
    },
  );
}
