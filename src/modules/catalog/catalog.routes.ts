import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { requireAdmin } from '../../middlewares/auth.js';
import { apiCache } from '../../utils/cache.js';
import {
  archiveIdentifierSchema,
  archiveQuerySchema,
  importArchiveMovieSchema,
  tmdbDiscoverQuerySchema,
  tmdbIdSchema,
} from './catalog.schema.js';
import {
  discoverTmdbMovies,
  getArchiveMovieStream,
  getTmdbMovieDetail,
  isTmdbConfigured,
  searchArchiveMovies,
  slugifyTitle,
} from './catalog.service.js';

export async function catalogRoutes(app: FastifyInstance) {
  // GET /api/catalog/archive — Kho phim Full miễn phí (Public Domain) từ Internet Archive
  app.get('/archive', async (request, reply) => {
    const parsed = archiveQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tham số truy vấn Internet Archive không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const cacheKey = `catalog:archive:${JSON.stringify(parsed.data)}`;
    const cached = apiCache.get<unknown>(cacheKey);
    if (cached) {
      reply.header('Cache-Control', 'public, max-age=300');
      return reply.send(cached);
    }

    try {
      const result = await searchArchiveMovies(parsed.data);
      apiCache.set(cacheKey, result, 10 * 60_000);
      reply.header('Cache-Control', 'public, max-age=300');
      return reply.send(result);
    } catch (err) {
      app.log.warn(err, 'Failed to fetch Internet Archive catalog');
      return reply.code(502).send({
        error: 'UpstreamError',
        message: 'Tạm thời không thể kết nối kho phim Internet Archive. Vui lòng thử lại sau.',
      });
    }
  });

  // GET /api/catalog/archive/:identifier/stream — Lấy link phát trực tiếp MP4 của phim Archive
  app.get<{ Params: { identifier: string } }>(
    '/archive/:identifier/stream',
    async (request, reply) => {
      const parsedId = archiveIdentifierSchema.safeParse(request.params.identifier);
      if (!parsedId.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Mã phim Internet Archive không hợp lệ.',
        });
      }

      const identifier = parsedId.data;
      const cacheKey = `catalog:archive:stream:${identifier}`;
      const cached = apiCache.get<unknown>(cacheKey);
      if (cached) {
        reply.header('Cache-Control', 'public, max-age=600');
        return reply.send(cached);
      }

      try {
        const movie = await getArchiveMovieStream(identifier);
        if (!movie) {
          return reply.code(404).send({
            error: 'NotFound',
            message: 'Không tìm thấy luồng video MP4 khả dụng cho bộ phim này.',
          });
        }
        const payload = { movie };
        apiCache.set(cacheKey, payload, 30 * 60_000);
        reply.header('Cache-Control', 'public, max-age=600');
        return reply.send(payload);
      } catch (err) {
        app.log.warn(err, 'Failed to resolve Archive stream');
        return reply.code(502).send({
          error: 'UpstreamError',
          message: 'Không thể lấy luồng phát từ Internet Archive.',
        });
      }
    },
  );

  // POST /api/catalog/archive/import — Admin nhập 1 chạm phim từ Internet Archive vào PostgreSQL
  app.post('/archive/import', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = importArchiveMovieSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Dữ liệu nhập phim không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { identifier, featured, genreSlugs } = parsed.data;
    const detail = await getArchiveMovieStream(identifier);
    if (!detail) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'Không tìm thấy nguồn video MP4 hợp lệ trên Internet Archive.',
      });
    }

    const slug = slugifyTitle(detail.title, identifier);
    const genres = genreSlugs.length
      ? await prisma.genre.findMany({ where: { slug: { in: genreSlugs } } })
      : [];

    const existing = await prisma.movie.findUnique({ where: { slug } });
    const movie = existing
      ? await prisma.movie.update({
          where: { id: existing.id },
          data: {
            title: detail.title,
            description: detail.description,
            releaseYear: detail.releaseYear,
            durationSeconds: detail.durationSeconds,
            posterUrl: detail.posterUrl,
            backdropUrl: detail.backdropUrl,
            streamUrl: detail.streamUrl,
            featured,
            isPublished: true,
          },
          include: { genres: { include: { genre: true } } },
        })
      : await prisma.movie.create({
          data: {
            slug,
            title: detail.title,
            description: detail.description,
            releaseYear: detail.releaseYear,
            durationSeconds: detail.durationSeconds,
            posterUrl: detail.posterUrl,
            backdropUrl: detail.backdropUrl,
            streamUrl: detail.streamUrl,
            rating: 7.5,
            featured,
            isPublished: true,
            genres: {
              create: genres.map((g) => ({ genreId: g.id })),
            },
          },
          include: { genres: { include: { genre: true } } },
        });

    apiCache.invalidatePrefix('movies:');
    return reply.code(existing ? 200 : 201).send({
      movie: {
        ...movie,
        genres: movie.genres.map((g) => g.genre),
      },
      imported: !existing,
    });
  });

  // GET /api/catalog/tmdb/status
  app.get('/tmdb/status', async (_request, reply) => {
    return reply.send({ configured: isTmdbConfigured() });
  });

  // GET /api/catalog/tmdb/discover
  app.get('/tmdb/discover', async (request, reply) => {
    if (!isTmdbConfigured()) {
      return reply.send({
        configured: false,
        movies: [],
        page: 1,
        totalPages: 0,
      });
    }

    const parsed = tmdbDiscoverQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tham số truy vấn TMDB không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const cacheKey = `catalog:tmdb:discover:${JSON.stringify(parsed.data)}`;
    const cached = apiCache.get<unknown>(cacheKey);
    if (cached) {
      reply.header('Cache-Control', 'public, max-age=300');
      return reply.send(cached);
    }

    try {
      const result = await discoverTmdbMovies(parsed.data);
      const payload = { configured: true, ...result };
      apiCache.set(cacheKey, payload, 10 * 60_000);
      reply.header('Cache-Control', 'public, max-age=300');
      return reply.send(payload);
    } catch (err) {
      app.log.warn(err, 'Failed to fetch TMDB discover');
      return reply.code(502).send({
        error: 'UpstreamError',
        message: 'Không thể kết nối TMDB API. Vui lòng kiểm tra lại TMDB_API_KEY.',
      });
    }
  });

  // GET /api/catalog/tmdb/:id
  app.get<{ Params: { id: string } }>('/tmdb/:id', async (request, reply) => {
    if (!isTmdbConfigured()) {
      return reply.code(503).send({
        error: 'NotConfigured',
        message: 'TMDB_API_KEY chưa được cấu hình trên máy chủ.',
      });
    }

    const parsedId = tmdbIdSchema.safeParse(request.params.id);
    if (!parsedId.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'ID phim TMDB không hợp lệ.',
      });
    }

    const cacheKey = `catalog:tmdb:detail:${parsedId.data}`;
    const cached = apiCache.get<unknown>(cacheKey);
    if (cached) {
      reply.header('Cache-Control', 'public, max-age=600');
      return reply.send(cached);
    }

    try {
      const movie = await getTmdbMovieDetail(parsedId.data);
      const payload = { movie };
      apiCache.set(cacheKey, payload, 30 * 60_000);
      reply.header('Cache-Control', 'public, max-age=600');
      return reply.send(payload);
    } catch (err) {
      app.log.warn(err, 'Failed to fetch TMDB detail');
      return reply.code(502).send({
        error: 'UpstreamError',
        message: 'Không thể tải thông tin chi tiết phim từ TMDB.',
      });
    }
  });
}
