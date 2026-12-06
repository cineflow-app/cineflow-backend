import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { requireAdmin } from '../../middlewares/auth.js';
import { apiCache } from '../../utils/cache.js';
import {
  archiveIdentifierSchema,
  archiveQuerySchema,
  bulkSyncArchiveSchema,
  importArchiveMovieSchema,
  importYoutubeMovieSchema,
  tmdbDiscoverQuerySchema,
  tmdbIdSchema,
  youtubeCatalogQuerySchema,
  youtubeVideoIdSchema,
} from './catalog.schema.js';
import {
  ARCHIVE_CATEGORY_GENRE_MAP,
  discoverTmdbMovies,
  getArchiveHomeRows,
  getArchiveMovieStream,
  getTmdbMovieDetail,
  getYoutubeMovieById,
  isTmdbConfigured,
  resolveSmartPoster,
  searchArchiveMovies,
  searchYoutubeMovies,
  slugifyTitle,
} from './catalog.service.js';

export async function catalogRoutes(app: FastifyInstance) {
  // GET /api/catalog/poster — Smart Poster Proxy (Archive -> Wikipedia -> Starlight SVG, 7d Edge Cache)
  app.get<{ Querystring: { id?: string; title?: string; year?: string } }>(
    '/poster',
    async (request, reply) => {
      const { id, title, year } = request.query;
      const result = await resolveSmartPoster({
        id: id?.slice(0, 180),
        title: title?.slice(0, 120),
        year: year?.slice(0, 8),
      });
      reply.header('Content-Type', result.contentType);
      reply.header(
        'Cache-Control',
        'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      );
      return reply.send(result.buffer);
    },
  );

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
    try {
      const result = await apiCache.getOrFetch(
        cacheKey,
        () => searchArchiveMovies(parsed.data),
        10 * 60_000,
        30 * 60_000,
      );
      reply.header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      return reply.send(result);
    } catch (err) {
      app.log.warn(err, 'Failed to fetch Internet Archive catalog');
      return reply.code(502).send({
        error: 'UpstreamError',
        message: 'Tạm thời không thể kết nối kho phim Internet Archive. Vui lòng thử lại sau.',
      });
    }
  });

  // GET /api/catalog/archive/home-rows — 6 hàng thể loại Netflix (~100 phim thật xem ngay)
  app.get('/archive/home-rows', async (_request, reply) => {
    try {
      const result = await apiCache.getOrFetch(
        'catalog:archive:home-rows',
        () => getArchiveHomeRows(),
        15 * 60_000,
        60 * 60_000,
      );
      reply.header('Cache-Control', 'public, max-age=120, s-maxage=300, stale-while-revalidate=900');
      return reply.send(result);
    } catch (err) {
      app.log.warn(err, 'Failed to fetch Internet Archive home rows');
      return reply.code(502).send({
        error: 'UpstreamError',
        message: 'Tạm thời không thể tải danh mục phim mở rộng.',
      });
    }
  });

  // POST /api/catalog/archive/bulk-sync — Admin đồng bộ hàng loạt phim thật vào PostgreSQL
  app.post('/archive/bulk-sync', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = bulkSyncArchiveSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tham số đồng bộ hàng loạt không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { category, count } = parsed.data;
    const searchRes = await searchArchiveMovies({ category, page: 1, limit: Math.min(48, count + 8) });
    const genreInfo = ARCHIVE_CATEGORY_GENRE_MAP[category] || ARCHIVE_CATEGORY_GENRE_MAP.classic;

    const genre = await prisma.genre.upsert({
      where: { slug: genreInfo.slug },
      update: { name: genreInfo.name },
      create: genreInfo,
    });

    let synced = 0;
    let skipped = 0;
    const candidates = searchRes.movies.slice(0, count);

    // Resolve stream URLs in small batches of 5 to stay fast and polite to archive.org
    for (let i = 0; i < candidates.length; i += 5) {
      const batch = candidates.slice(i, i + 5);
      const details = await Promise.all(
        batch.map((item) => getArchiveMovieStream(item.identifier).catch(() => null)),
      );

      for (const detail of details) {
        if (!detail) {
          skipped += 1;
          continue;
        }
        const slug = slugifyTitle(detail.title, detail.identifier);
        const existing = await prisma.movie.findUnique({ where: { slug } });
        if (existing) {
          skipped += 1;
          continue;
        }

        const created = await prisma.movie.create({
          data: {
            slug,
            title: detail.title,
            description: detail.description,
            releaseYear: detail.releaseYear,
            durationSeconds: detail.durationSeconds,
            posterUrl: detail.posterUrl,
            backdropUrl: detail.backdropUrl,
            streamUrl: detail.streamUrl,
            rating: Number((7.2 + Math.random() * 1.4).toFixed(1)),
            featured: false,
            isPublished: true,
            genres: {
              create: [{ genreId: genre.id }],
            },
          },
        });
        if (created) synced += 1;
      }
    }

    apiCache.invalidatePrefix('movies:');
    apiCache.invalidatePrefix('genres:');
    const totalInDb = await prisma.movie.count({ where: { isPublished: true } });

    return reply.send({ synced, skipped, totalInDb, category });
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
      try {
        const movie = await apiCache.getOrFetch(
          cacheKey,
          () => getArchiveMovieStream(identifier),
          30 * 60_000,
          60 * 60_000,
        );
        if (!movie) {
          return reply.code(404).send({
            error: 'NotFound',
            message: 'Không tìm thấy luồng video MP4 khả dụng cho bộ phim này.',
          });
        }
        reply.header('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=1800');
        return reply.send({ movie });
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
    try {
      const result = await apiCache.getOrFetch(
        cacheKey,
        () => discoverTmdbMovies(parsed.data),
        10 * 60_000,
        30 * 60_000,
      );
      reply.header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      return reply.send({ configured: true, ...result });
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
    try {
      const movie = await apiCache.getOrFetch(
        cacheKey,
        () => getTmdbMovieDetail(parsedId.data),
        30 * 60_000,
        60 * 60_000,
      );
      reply.header('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=1800');
      return reply.send({ movie });
    } catch (err) {
      app.log.warn(err, 'Failed to fetch TMDB detail');
      return reply.code(502).send({
        error: 'UpstreamError',
        message: 'Không thể tải thông tin chi tiết phim từ TMDB.',
      });
    }
  });

  // GET /api/catalog/youtube — Kho phim Việt Nam & Quốc tế Full HD chính chủ (YouTube API v3 + Curated fallback)
  app.get('/youtube', async (request, reply) => {
    const parsed = youtubeCatalogQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tham số truy vấn kho YouTube không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const cacheKey = `catalog:youtube:${JSON.stringify(parsed.data)}`;
    const result = await apiCache.getOrFetch(
      cacheKey,
      () => searchYoutubeMovies(parsed.data),
      6 * 60 * 60_000,
      12 * 60 * 60_000,
    );
    reply.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=7200');
    return reply.send(result);
  });

  // GET /api/catalog/youtube/:videoId — Chi tiết 1 phim YouTube hợp pháp để phát Full HD
  app.get<{ Params: { videoId: string } }>('/youtube/:videoId', async (request, reply) => {
    const parsedId = youtubeVideoIdSchema.safeParse(request.params.videoId);
    if (!parsedId.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Mã video YouTube không hợp lệ.',
      });
    }

    const cacheKey = `catalog:youtube:video:${parsedId.data}`;
    const movie = await apiCache.getOrFetch(
      cacheKey,
      () => getYoutubeMovieById(parsedId.data),
      60 * 60_000,
      6 * 60 * 60_000,
    );

    if (!movie) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'Video YouTube này không tồn tại hoặc không cho phép nhúng công khai.',
      });
    }

    reply.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=7200');
    return reply.send({ movie });
  });

  // POST /api/catalog/youtube/import — Admin nhập 1 chạm phim YouTube chính chủ vào Neon PostgreSQL
  app.post('/youtube/import', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = importYoutubeMovieSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Dữ liệu nhập phim YouTube không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { videoId, title, description, releaseYear, region, featured, genreSlugs } = parsed.data;
    const ytMovie = await getYoutubeMovieById(videoId);
    if (!ytMovie) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'Không thể xác minh video YouTube công khai cho phép nhúng.',
      });
    }

    const finalTitle = title || ytMovie.title;
    const slug = slugifyTitle(finalTitle, `yt-${videoId}`);
    const defaultGenreSlug =
      region === 'vn' ? 'phim-viet-nam' : region === 'anime' ? 'anime' : 'quoc-te-hd';
    const defaultGenreName =
      region === 'vn' ? 'Phim Việt Nam' : region === 'anime' ? 'Anime' : 'Quốc tế HD';

    const primaryGenre = await prisma.genre.upsert({
      where: { slug: defaultGenreSlug },
      update: { name: defaultGenreName },
      create: { slug: defaultGenreSlug, name: defaultGenreName },
    });

    const extraGenres = genreSlugs.length
      ? await prisma.genre.findMany({ where: { slug: { in: genreSlugs } } })
      : [];
    const genreIds = Array.from(new Set([primaryGenre.id, ...extraGenres.map((g) => g.id)]));

    const existing = await prisma.movie.findUnique({ where: { slug } });
    const movie = existing
      ? await prisma.movie.update({
          where: { id: existing.id },
          data: {
            title: finalTitle,
            description: description || ytMovie.description,
            releaseYear: releaseYear || ytMovie.releaseYear,
            posterUrl: ytMovie.posterUrl,
            backdropUrl: ytMovie.backdropUrl,
            streamUrl: ytMovie.watchUrl,
            featured,
            isPublished: true,
          },
          include: { genres: { include: { genre: true } } },
        })
      : await prisma.movie.create({
          data: {
            slug,
            title: finalTitle,
            description: description || ytMovie.description,
            releaseYear: releaseYear || ytMovie.releaseYear,
            durationSeconds: 2700,
            posterUrl: ytMovie.posterUrl,
            backdropUrl: ytMovie.backdropUrl,
            streamUrl: ytMovie.watchUrl,
            rating: 8.4,
            featured,
            isPublished: true,
            genres: {
              create: genreIds.map((genreId) => ({ genreId })),
            },
          },
          include: { genres: { include: { genre: true } } },
        });

    apiCache.invalidatePrefix('movies:');
    apiCache.invalidatePrefix('genres:');
    return reply.code(existing ? 200 : 201).send({
      movie: {
        ...movie,
        genres: movie.genres.map((g) => g.genre),
      },
      imported: !existing,
    });
  });
}
