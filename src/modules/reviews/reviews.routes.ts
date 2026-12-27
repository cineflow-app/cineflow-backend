import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { optionalAuth, requireAdmin, requireAuth } from '../../middlewares/auth.js';
import { apiCache } from '../../utils/cache.js';

const upsertReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Điểm từ 1 đến 10').max(10, 'Điểm từ 1 đến 10'),
  comment: z
    .string()
    .trim()
    .min(3, 'Bình luận cần ít nhất 3 ký tự')
    .max(1000, 'Bình luận tối đa 1000 ký tự'),
});

const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  sort: z.enum(['newest', 'helpful', 'highest', 'lowest']).default('newest'),
});

const createReplySchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'Phản hồi cần ít nhất 2 ký tự')
    .max(500, 'Phản hồi tối đa 500 ký tự'),
});

const adminListReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  status: z.enum(['all', 'visible', 'hidden']).default('all'),
  q: z.string().trim().max(120).optional(),
});

const moderateReviewSchema = z.object({
  isHidden: z.boolean(),
  moderationNote: z.string().trim().max(300).optional(),
});

async function recalculateMovieRating(movieId: string) {
  const agg = await prisma.review.aggregate({
    where: { movieId, isHidden: false },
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
  // GET /api/reviews/admin/list — Admin xem & kiểm duyệt toàn bộ bình luận hệ thống
  app.get('/admin/list', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = adminListReviewsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tham số lọc bình luận không hợp lệ.',
      });
    }

    const { page, limit, status, q } = parsed.data;
    const where: Prisma.ReviewWhereInput = {
      ...(status === 'visible' ? { isHidden: false } : {}),
      ...(status === 'hidden' ? { isHidden: true } : {}),
      ...(q
        ? {
            OR: [
              { comment: { contains: q, mode: 'insensitive' } },
              { user: { name: { contains: q, mode: 'insensitive' } } },
              { user: { email: { contains: q, mode: 'insensitive' } } },
              { movie: { title: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [reviews, total, totalAll, hiddenCount] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          movie: { select: { id: true, slug: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.review.count({ where }),
      prisma.review.count(),
      prisma.review.count({ where: { isHidden: true } }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return reply.send({
      reviews,
      total,
      page,
      limit,
      totalPages,
      stats: {
        totalAll,
        visibleCount: totalAll - hiddenCount,
        hiddenCount,
      },
    });
  });

  // PATCH /api/reviews/admin/:reviewId/moderate — Admin ẩn/hiện bình luận vi phạm
  app.patch<{ Params: { reviewId: string } }>(
    '/admin/:reviewId/moderate',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const parsed = moderateReviewSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Dữ liệu kiểm duyệt không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const existing = await prisma.review.findUnique({ where: { id: request.params.reviewId } });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy đánh giá.' });
      }

      const review = await prisma.review.update({
        where: { id: existing.id },
        data: {
          isHidden: parsed.data.isHidden,
          moderationNote: parsed.data.isHidden ? parsed.data.moderationNote || null : null,
          moderatedAt: parsed.data.isHidden ? new Date() : null,
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          movie: { select: { id: true, slug: true, title: true } },
        },
      });

      await recalculateMovieRating(existing.movieId);
      return reply.send({ review });
    },
  );

  // DELETE /api/reviews/admin/:reviewId — Admin xóa vĩnh viễn bình luận vi phạm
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

  // POST /api/reviews/:reviewId/like — Thích / Bỏ thích bình luận (toggle)
  app.post<{ Params: { reviewId: string } }>(
    '/:reviewId/like',
    {
      preHandler: [requireAuth],
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { reviewId } = request.params;
      const userId = request.authUser!.sub;

      const review = await prisma.review.findFirst({
        where: { id: reviewId, isHidden: false },
        select: { id: true },
      });
      if (!review) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bình luận.' });
      }

      const existing = await prisma.reviewLike.findUnique({
        where: { reviewId_userId: { reviewId, userId } },
      });

      let liked: boolean;
      if (existing) {
        await prisma.reviewLike.delete({ where: { id: existing.id } });
        liked = false;
      } else {
        await prisma.reviewLike.create({ data: { reviewId, userId } });
        liked = true;
      }

      const likesCount = await prisma.reviewLike.count({ where: { reviewId } });
      return reply.send({ liked, likesCount });
    },
  );

  // POST /api/reviews/:reviewId/replies — Trả lời bình luận (Threaded Reply)
  app.post<{ Params: { reviewId: string } }>(
    '/:reviewId/replies',
    {
      preHandler: [requireAuth],
      config: { rateLimit: { max: 15, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = createReplySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Nội dung phản hồi không hợp lệ (2–500 ký tự).',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { reviewId } = request.params;
      const review = await prisma.review.findFirst({
        where: { id: reviewId, isHidden: false },
        select: { id: true },
      });
      if (!review) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bình luận.' });
      }

      const created = await prisma.reviewReply.create({
        data: {
          reviewId,
          userId: request.authUser!.sub,
          content: parsed.data.content,
        },
        include: {
          user: { select: { id: true, name: true, role: true } },
        },
      });

      return reply.code(201).send({ reply: created });
    },
  );

  // DELETE /api/reviews/replies/:replyId — Xóa phản hồi (chỉ chủ sở hữu hoặc ADMIN — chống IDOR)
  app.delete<{ Params: { replyId: string } }>(
    '/replies/:replyId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const existing = await prisma.reviewReply.findUnique({
        where: { id: request.params.replyId },
      });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phản hồi.' });
      }

      if (existing.userId !== request.authUser!.sub && request.authUser!.role !== 'ADMIN') {
        return reply.code(403).send({
          error: 'Forbidden',
          message: 'Bạn không có quyền xóa phản hồi của người khác.',
        });
      }

      await prisma.reviewReply.delete({ where: { id: existing.id } });
      return reply.send({ ok: true });
    },
  );

  // GET /api/reviews/:movieId — Danh sách đánh giá & bình luận của phim (phân trang + sắp xếp)
  app.get<{ Params: { movieId: string } }>(
    '/:movieId',
    { preHandler: [optionalAuth] },
    async (request, reply) => {
      const parsed = listReviewsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Tham số phân trang đánh giá không hợp lệ.',
        });
      }

      const { movieId } = request.params;
      const { page, limit, sort } = parsed.data;

      const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
        sort === 'helpful'
          ? [{ likes: { _count: 'desc' } }, { createdAt: 'desc' }]
          : sort === 'highest'
            ? [{ rating: 'desc' }, { createdAt: 'desc' }]
            : sort === 'lowest'
              ? [{ rating: 'asc' }, { createdAt: 'desc' }]
              : [{ createdAt: 'desc' }];

      const where: Prisma.ReviewWhereInput = { movieId, isHidden: false };
      const viewerId = request.authUser?.sub;

      const [rawReviews, agg, myReview] = await Promise.all([
        prisma.review.findMany({
          where,
          include: {
            user: { select: { id: true, name: true, role: true } },
            _count: { select: { likes: true, replies: true } },
            ...(viewerId
              ? { likes: { where: { userId: viewerId }, select: { id: true } } }
              : {}),
            replies: {
              orderBy: { createdAt: 'asc' },
              take: 50,
              include: {
                user: { select: { id: true, name: true, role: true } },
              },
            },
          },
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.review.aggregate({
          where,
          _avg: { rating: true },
          _count: { id: true },
        }),
        viewerId
          ? prisma.review.findUnique({
              where: {
                userId_movieId: { userId: viewerId, movieId },
              },
              include: {
                user: { select: { id: true, name: true, role: true } },
              },
            })
          : Promise.resolve(null),
      ]);

      const reviews = rawReviews.map((r) => ({
        id: r.id,
        userId: r.userId,
        movieId: r.movieId,
        rating: r.rating,
        comment: r.comment,
        isHidden: r.isHidden,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        user: r.user,
        likesCount: r._count.likes,
        likedByMe: Array.isArray((r as { likes?: unknown[] }).likes)
          ? ((r as { likes?: unknown[] }).likes?.length ?? 0) > 0
          : false,
        repliesCount: r._count.replies,
        replies: r.replies,
      }));

      const total = agg._count.id;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const averageRating =
        total > 0 && agg._avg.rating !== null ? Number(agg._avg.rating.toFixed(1)) : null;

      return reply.send({
        reviews,
        total,
        page,
        limit,
        totalPages,
        hasMore: page < totalPages,
        averageRating,
        myReview,
      });
    },
  );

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
}
