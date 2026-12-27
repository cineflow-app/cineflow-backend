import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { optionalAuth, requireAdmin, requireAuth } from '../../middlewares/auth.js';
import { apiCache } from '../../utils/cache.js';
import { checkStreamHealth } from '../../utils/stream-health.js';
import { buildMovieSearchText, normalizeVietnamese } from '../../utils/text.js';
import { buildTasteSignals, scorePersonalizedMovies } from './recommendations.js';
import {
  createEpisodeSchema,
  createMovieSchema,
  listMoviesQuerySchema,
  updateMovieSchema,
} from './movies.schema.js';

function serializeMovie(
  movie: {
    id: string;
    slug: string;
    title: string;
    description: string;
    releaseYear: number;
    durationSeconds: number;
    posterUrl: string;
    backdropUrl: string;
    streamUrl: string;
    trailerUrl: string | null;
    rating: number;
    featured: boolean;
    isPublished: boolean;
    createdAt: Date;
    genres: { genre: { id: string; name: string; slug: string } }[];
  },
) {
  return {
    ...movie,
    genres: movie.genres.map((g) => g.genre),
  };
}

export async function moviesRoutes(app: FastifyInstance) {
  // GET /api/movies/trending — Top 10 xu hướng theo lượt xem 7 ngày + viewCount + rating
  app.get<{ Querystring: { limit?: string } }>('/trending', async (request, reply) => {
    const rawLimit = Number(request.query.limit ?? 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.floor(rawLimit))) : 10;
    const cacheKey = `movies:trending:${limit}`;

    const payload = await apiCache.getOrFetch(
      cacheKey,
      async () => {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const [recentGroups, candidates] = await Promise.all([
          prisma.watchHistory.groupBy({
            by: ['movieId'],
            where: { lastWatchedAt: { gte: sevenDaysAgo } },
            _count: { movieId: true },
          }),
          prisma.movie.findMany({
            where: { isPublished: true },
            include: { genres: { include: { genre: true } } },
            orderBy: [{ viewCount: 'desc' }, { rating: 'desc' }, { releaseYear: 'desc' }],
            take: 60,
          }),
        ]);

        const recentMap = new Map(recentGroups.map((g) => [g.movieId, g._count.movieId]));
        const ranked = candidates
          .map((m) => {
            const recentViews = recentMap.get(m.id) ?? 0;
            const trendScore = recentViews * 5 + m.viewCount * 0.5 + m.rating * 2 + (m.featured ? 1.5 : 0);
            return { movie: m, trendScore };
          })
          .sort((a, b) => b.trendScore - a.trendScore)
          .slice(0, limit)
          .map(({ movie }) => serializeMovie(movie));

        return { movies: ranked };
      },
      60_000,
      300_000,
    );

    reply.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
    return reply.send(payload);
  });

  // GET /api/movies/recommendations — Gợi ý "Dành riêng cho bạn" dựa trên lịch sử xem, yêu thích & đánh giá
  app.get<{ Querystring: { limit?: string } }>(
    '/recommendations',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const userId = request.authUser!.sub;
      const rawLimit = Number(request.query.limit ?? 10);
      const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.floor(rawLimit))) : 10;

      const [history, watchlist, reviews, candidates] = await Promise.all([
        prisma.watchHistory.findMany({
          where: { userId },
          select: {
            movieId: true,
            completed: true,
            movie: { select: { genres: { select: { genre: { select: { slug: true, name: true } } } } } },
          },
          orderBy: { lastWatchedAt: 'desc' },
          take: 40,
        }),
        prisma.watchlist.findMany({
          where: { userId },
          select: {
            movieId: true,
            movie: { select: { genres: { select: { genre: { select: { slug: true, name: true } } } } } },
          },
          take: 40,
        }),
        prisma.review.findMany({
          where: { userId, rating: { gte: 4 } },
          select: {
            movieId: true,
            rating: true,
            movie: { select: { genres: { select: { genre: { select: { slug: true, name: true } } } } } },
          },
          take: 30,
        }),
        prisma.movie.findMany({
          where: { isPublished: true },
          include: { genres: { include: { genre: true } } },
          orderBy: [{ rating: 'desc' }, { viewCount: 'desc' }],
          take: 80,
        }),
      ]);

      const signals = buildTasteSignals({
        history: history.map((h) => ({
          movieId: h.movieId,
          completed: h.completed,
          genres: h.movie.genres.map((g) => g.genre),
        })),
        watchlist: watchlist.map((w) => ({
          movieId: w.movieId,
          genres: w.movie.genres.map((g) => g.genre),
        })),
        reviews: reviews.map((r) => ({
          movieId: r.movieId,
          rating: r.rating,
          genres: r.movie.genres.map((g) => g.genre),
        })),
      });

      const serialized = candidates.map((m) => serializeMovie(m));
      const result = scorePersonalizedMovies(serialized, signals, limit);

      return reply.send(result);
    },
  );

  // POST /api/movies/:id/view — Ghi nhận lượt xem thật (rate-limited)
  app.post<{ Params: { id: string } }>(
    '/:id/view',
    {
      config: {
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const updated = await prisma.movie
        .update({
          where: { id },
          data: { viewCount: { increment: 1 } },
          select: { id: true, viewCount: true },
        })
        .catch(() => null);

      if (!updated) {
        return reply.code(404).send({ error: 'NotFound', message: 'Phim không tồn tại.' });
      }

      apiCache.invalidatePrefix('movies:trending:');
      return reply.send({ ok: true, viewCount: updated.viewCount });
    },
  );

  // GET /api/movies/genres
  app.get('/genres', async (_request, reply) => {
    const payload = await apiCache.getOrFetch(
      'genres:all',
      async () => {
        const genres = await prisma.genre.findMany({
          orderBy: { name: 'asc' },
        });
        return { genres };
      },
      60_000,
      300_000,
    );
    reply.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=600');
    return reply.send(payload);
  });

  // GET /api/movies
  app.get('/', async (request, reply) => {
    const parsed = listMoviesQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tham số truy vấn không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { q, genre, year, yearFrom, yearTo, minRating, sort, featured, page, limit } = parsed.data;
    const cacheKey = `movies:list:${JSON.stringify(parsed.data)}`;
    const cached = apiCache.get<unknown>(cacheKey);
    if (cached) {
      reply.header('Cache-Control', 'public, max-age=30');
      return reply.send(cached);
    }

    const where: Prisma.MovieWhereInput = { isPublished: true };

    if (q) {
      const normalizedQ = normalizeVietnamese(q);
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        ...(normalizedQ ? [{ searchText: { contains: normalizedQ } }] : []),
      ];
    }
    if (genre) {
      where.genres = { some: { genre: { slug: genre } } };
    }
    if (year) {
      where.releaseYear = year;
    } else if (yearFrom !== undefined || yearTo !== undefined) {
      where.releaseYear = {
        ...(yearFrom !== undefined ? { gte: yearFrom } : {}),
        ...(yearTo !== undefined ? { lte: yearTo } : {}),
      };
    }
    if (minRating !== undefined) {
      where.rating = { gte: minRating };
    }
    if (featured !== undefined) {
      where.featured = featured === 'true';
    }

    const orderByMap: Record<typeof sort, Prisma.MovieOrderByWithRelationInput[]> = {
      featured: [{ featured: 'desc' }, { rating: 'desc' }, { createdAt: 'desc' }],
      rating: [{ rating: 'desc' }, { releaseYear: 'desc' }],
      rating_asc: [{ rating: 'asc' }, { releaseYear: 'desc' }],
      newest: [{ releaseYear: 'desc' }, { createdAt: 'desc' }],
      oldest: [{ releaseYear: 'asc' }, { rating: 'desc' }],
      duration_desc: [{ durationSeconds: 'desc' }, { rating: 'desc' }],
      duration_asc: [{ durationSeconds: 'asc' }, { rating: 'desc' }],
      title: [{ title: 'asc' }],
      title_desc: [{ title: 'desc' }],
    };

    const payload = await apiCache.getOrFetch(
      cacheKey,
      async () => {
        const [total, items] = await prisma.$transaction([
          prisma.movie.count({ where }),
          prisma.movie.findMany({
            where,
            include: { genres: { include: { genre: true } } },
            orderBy: orderByMap[sort],
            skip: (page - 1) * limit,
            take: limit,
          }),
        ]);

        return {
          movies: items.map(serializeMovie),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        };
      },
      30_000,
      180_000,
    );
    reply.header('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    return reply.send(payload);
  });

  // GET /api/movies/:slug
  app.get<{ Params: { slug: string } }>(
    '/:slug',
    { preHandler: [optionalAuth] },
    async (request, reply) => {
      const { slug } = request.params;
      const movie = await prisma.movie.findUnique({
        where: { slug },
        include: {
          genres: { include: { genre: true } },
          episodes: {
            orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }],
          },
        },
      });

      if (!movie || (!movie.isPublished && request.authUser?.role !== 'ADMIN')) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phim.' });
      }

      let watchProgress: { progressSeconds: number; durationSeconds: number; completed: boolean } | null = null;
      let episodeProgress: Record<
        string,
        { progressSeconds: number; durationSeconds: number; completed: boolean; lastWatchedAt: Date }
      > = {};
      let lastWatchedEpisodeId: string | null = null;
      let inWatchlist = false;

      if (request.authUser) {
        const [history, wl, epRows] = await Promise.all([
          prisma.watchHistory.findUnique({
            where: { userId_movieId: { userId: request.authUser.sub, movieId: movie.id } },
            select: { progressSeconds: true, durationSeconds: true, completed: true },
          }),
          prisma.watchlist.findUnique({
            where: { userId_movieId: { userId: request.authUser.sub, movieId: movie.id } },
            select: { id: true },
          }),
          movie.episodes.length > 0
            ? prisma.episodeProgress.findMany({
                where: { userId: request.authUser.sub, movieId: movie.id },
                orderBy: { lastWatchedAt: 'desc' },
                select: {
                  episodeId: true,
                  progressSeconds: true,
                  durationSeconds: true,
                  completed: true,
                  lastWatchedAt: true,
                },
              })
            : Promise.resolve([]),
        ]);
        watchProgress = history;
        inWatchlist = Boolean(wl);
        if (epRows.length > 0) {
          lastWatchedEpisodeId = epRows[0].episodeId;
          episodeProgress = Object.fromEntries(
            epRows.map((row) => [
              row.episodeId,
              {
                progressSeconds: row.progressSeconds,
                durationSeconds: row.durationSeconds,
                completed: row.completed,
                lastWatchedAt: row.lastWatchedAt,
              },
            ]),
          );
        }
      }

      return reply.send({
        movie: serializeMovie(movie),
        episodes: movie.episodes,
        watchProgress,
        episodeProgress,
        lastWatchedEpisodeId,
        inWatchlist,
      });
    },
  );

  // POST /api/movies (Admin only)
  app.post('/', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = createMovieSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Dữ liệu phim không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { genreSlugs, trailerUrl, ...data } = parsed.data;
    const existing = await prisma.movie.findUnique({ where: { slug: data.slug } });
    if (existing) {
      return reply.code(409).send({ error: 'Conflict', message: 'Slug phim đã tồn tại.' });
    }

    const genres = genreSlugs.length
      ? await prisma.genre.findMany({ where: { slug: { in: genreSlugs } } })
      : [];

    const created = await prisma.movie.create({
      data: {
        ...data,
        searchText: buildMovieSearchText(
          data.title,
          data.description,
          genres.map((g) => g.name),
        ),
        trailerUrl: trailerUrl || null,
        genres: {
          create: genres.map((g) => ({ genreId: g.id })),
        },
      },
      include: { genres: { include: { genre: true } } },
    });

    apiCache.invalidatePrefix('movies:');
    return reply.code(201).send({ movie: serializeMovie(created) });
  });

  // PATCH /api/movies/:id (Admin only)
  app.patch<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const parsed = updateMovieSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Dữ liệu cập nhật không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { id } = request.params;
      const existing = await prisma.movie.findUnique({ where: { id } });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phim.' });
      }

      const { genreSlugs, trailerUrl, ...rest } = parsed.data;

      const updated = await prisma.$transaction(async (tx) => {
        if (genreSlugs) {
          await tx.movieGenre.deleteMany({ where: { movieId: id } });
          const genres = await tx.genre.findMany({ where: { slug: { in: genreSlugs } } });
          if (genres.length) {
            await tx.movieGenre.createMany({
              data: genres.map((g) => ({ movieId: id, genreId: g.id })),
            });
          }
        }

        const nextTitle = rest.title ?? existing.title;
        const nextDesc = rest.description ?? existing.description;
        const activeGenres = await tx.movieGenre.findMany({
          where: { movieId: id },
          include: { genre: { select: { name: true } } },
        });

        return tx.movie.update({
          where: { id },
          data: {
            ...rest,
            searchText: buildMovieSearchText(
              nextTitle,
              nextDesc,
              activeGenres.map((g) => g.genre.name),
            ),
            ...(trailerUrl !== undefined ? { trailerUrl: trailerUrl || null } : {}),
          },
          include: { genres: { include: { genre: true } } },
        });
      });

      apiCache.invalidatePrefix('movies:');
      return reply.send({ movie: serializeMovie(updated) });
    },
  );

  // DELETE /api/movies/:id (Admin only)
  app.delete<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { id } = request.params;
      const existing = await prisma.movie.findUnique({ where: { id } });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phim.' });
      }

      await prisma.movie.delete({ where: { id } });
      apiCache.invalidatePrefix('movies:');
      return reply.send({ ok: true });
    },
  );

  // POST /api/movies/:id/episodes (Admin only — Thêm tập cho phim bộ)
  app.post<{ Params: { id: string } }>(
    '/:id/episodes',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const parsed = createEpisodeSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Dữ liệu tập phim không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { id } = request.params;
      const movie = await prisma.movie.findUnique({ where: { id } });
      if (!movie) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phim.' });
      }

      const { description, thumbnailUrl, ...rest } = parsed.data;
      const episode = await prisma.$transaction(async (tx) => {
        if (!movie.isSeries) {
          await tx.movie.update({ where: { id }, data: { isSeries: true } });
        }
        return tx.episode.upsert({
          where: {
            movieId_seasonNumber_episodeNumber: {
              movieId: id,
              seasonNumber: rest.seasonNumber,
              episodeNumber: rest.episodeNumber,
            },
          },
          update: {
            title: rest.title,
            description: description || null,
            durationSeconds: rest.durationSeconds,
            streamUrl: rest.streamUrl,
            thumbnailUrl: thumbnailUrl || null,
          },
          create: {
            movieId: id,
            ...rest,
            description: description || null,
            thumbnailUrl: thumbnailUrl || null,
          },
        });
      });

      apiCache.invalidatePrefix('movies:');
      return reply.code(201).send({ episode });
    },
  );

  // DELETE /api/movies/:id/episodes/:episodeId (Admin only)
  app.delete<{ Params: { id: string; episodeId: string } }>(
    '/:id/episodes/:episodeId',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const deleted = await prisma.episode.deleteMany({
        where: { id: request.params.episodeId, movieId: request.params.id },
      });
      if (deleted.count === 0) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy tập phim.' });
      }
      apiCache.invalidatePrefix('movies:');
      return reply.send({ ok: true });
    },
  );

  // POST /api/movies/:id/check-stream — Admin kiểm tra sức khỏe link phát của 1 phim
  app.post<{ Params: { id: string } }>(
    '/:id/check-stream',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const movie = await prisma.movie.findUnique({
        where: { id: request.params.id },
        select: { id: true, slug: true, title: true, streamUrl: true },
      });
      if (!movie) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phim.' });
      }

      const health = await checkStreamHealth(movie.streamUrl);
      return reply.send({
        result: {
          movieId: movie.id,
          slug: movie.slug,
          title: movie.title,
          ...health,
        },
      });
    },
  );

  // POST /api/movies/admin/check-streams — Admin kiểm tra sức khỏe hàng loạt luồng phát
  app.post(
    '/admin/check-streams',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const batchSchema = z.object({
        movieIds: z.array(z.string().min(1)).max(15).optional(),
        limit: z.coerce.number().int().min(1).max(15).default(12),
      });
      const parsed = batchSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Danh sách kiểm tra luồng phát không hợp lệ (tối đa 15 phim/lần).',
        });
      }

      const { movieIds, limit } = parsed.data;
      const movies = await prisma.movie.findMany({
        where: movieIds && movieIds.length > 0 ? { id: { in: movieIds } } : { isPublished: true },
        select: { id: true, slug: true, title: true, streamUrl: true },
        orderBy: [{ viewCount: 'desc' }, { updatedAt: 'desc' }],
        take: limit,
      });

      const results = [];
      const concurrency = 4;
      for (let i = 0; i < movies.length; i += concurrency) {
        const chunk = movies.slice(i, i + concurrency);
        const chunkResults = await Promise.all(
          chunk.map(async (m) => {
            const health = await checkStreamHealth(m.streamUrl);
            return {
              movieId: m.id,
              slug: m.slug,
              title: m.title,
              ...health,
            };
          }),
        );
        results.push(...chunkResults);
      }

      const summary = {
        checked: results.length,
        healthy: results.filter((r) => r.status === 'healthy').length,
        degraded: results.filter((r) => r.status === 'degraded').length,
        broken: results.filter((r) => r.status === 'broken' || r.status === 'blocked').length,
      };

      return reply.send({ results, summary });
    },
  );
}
