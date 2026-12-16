import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { optionalAuth, requireAuth } from '../../middlewares/auth.js';
import { normalizeVietnamese } from '../../utils/text.js';
import {
  addPlaylistMovieSchema,
  createPlaylistSchema,
  updatePlaylistSchema,
} from './playlists.schema.js';

function makePlaylistSlug(title: string): string {
  const base = normalizeVietnamese(title)
    .replace(/\s+/g, '-')
    .slice(0, 48)
    .replace(/^-+|-+$/g, '');
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'bo-suu-tap'}-${suffix}`;
}

export async function playlistsRoutes(app: FastifyInstance) {
  // GET /api/playlists/public — Duyệt các bộ sưu tập công khai của cộng đồng
  app.get('/public', async (_request, reply) => {
    const playlists = await prisma.playlist.findMany({
      where: { isPublic: true },
      orderBy: { updatedAt: 'desc' },
      take: 24,
      include: {
        user: { select: { id: true, name: true } },
        items: {
          orderBy: [{ position: 'asc' }, { addedAt: 'desc' }],
          take: 4,
          include: {
            movie: { select: { id: true, slug: true, title: true, posterUrl: true } },
          },
        },
        _count: { select: { items: true } },
      },
    });

    return reply.send({
      playlists: playlists.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        description: p.description,
        isPublic: p.isPublic,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        owner: p.user,
        movieCount: p._count.items,
        previewPosters: p.items.map((i) => i.movie.posterUrl),
      })),
    });
  });

  // GET /api/playlists/mine — Danh sách bộ sưu tập của chính user hiện tại
  app.get('/mine', { preHandler: [requireAuth] }, async (request, reply) => {
    const userId = request.authUser!.sub;
    const playlists = await prisma.playlist.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        items: {
          orderBy: [{ position: 'asc' }, { addedAt: 'desc' }],
          include: {
            movie: { select: { id: true, posterUrl: true } },
          },
        },
      },
    });

    return reply.send({
      playlists: playlists.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        description: p.description,
        isPublic: p.isPublic,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        movieCount: p.items.length,
        movieIds: p.items.map((i) => i.movieId),
        previewPosters: p.items.slice(0, 4).map((i) => i.movie.posterUrl),
      })),
    });
  });

  // GET /api/playlists/:slug — Xem chi tiết 1 bộ sưu tập (công khai hoặc của chủ sở hữu)
  app.get<{ Params: { slug: string } }>(
    '/:slug',
    { preHandler: [optionalAuth] },
    async (request, reply) => {
      const playlist = await prisma.playlist.findUnique({
        where: { slug: request.params.slug },
        include: {
          user: { select: { id: true, name: true } },
          items: {
            orderBy: [{ position: 'asc' }, { addedAt: 'desc' }],
            include: {
              movie: {
                include: { genres: { include: { genre: true } } },
              },
            },
          },
        },
      });

      if (!playlist) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bộ sưu tập.' });
      }

      const isOwner = request.authUser?.sub === playlist.userId;
      if (!playlist.isPublic && !isOwner) {
        return reply
          .code(403)
          .send({ error: 'Forbidden', message: 'Bộ sưu tập này đang ở chế độ riêng tư.' });
      }

      return reply.send({
        playlist: {
          id: playlist.id,
          slug: playlist.slug,
          title: playlist.title,
          description: playlist.description,
          isPublic: playlist.isPublic,
          createdAt: playlist.createdAt,
          updatedAt: playlist.updatedAt,
          owner: playlist.user,
          isOwner,
          movies: playlist.items.map((item) => ({
            ...item.movie,
            genres: item.movie.genres.map((g) => g.genre),
          })),
        },
      });
    },
  );

  // POST /api/playlists — Tạo bộ sưu tập mới
  app.post('/', { preHandler: [requireAuth] }, async (request, reply) => {
    const parsed = createPlaylistSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Dữ liệu bộ sưu tập không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const userId = request.authUser!.sub;
    const count = await prisma.playlist.count({ where: { userId } });
    if (count >= 30) {
      return reply
        .code(400)
        .send({ error: 'LimitExceeded', message: 'Mỗi tài khoản tối đa 30 bộ sưu tập.' });
    }

    const created = await prisma.playlist.create({
      data: {
        userId,
        slug: makePlaylistSlug(parsed.data.title),
        title: parsed.data.title,
        description: parsed.data.description || null,
        isPublic: parsed.data.isPublic,
      },
    });

    return reply.code(201).send({
      playlist: {
        ...created,
        movieCount: 0,
        movieIds: [],
        previewPosters: [],
      },
    });
  });

  // PATCH /api/playlists/:id — Sửa bộ sưu tập (chỉ chủ sở hữu)
  app.patch<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = updatePlaylistSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Dữ liệu cập nhật không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const existing = await prisma.playlist.findUnique({ where: { id: request.params.id } });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bộ sưu tập.' });
      }
      if (existing.userId !== request.authUser!.sub) {
        return reply.code(403).send({ error: 'Forbidden', message: 'Bạn không có quyền sửa bộ sưu tập này.' });
      }

      const updated = await prisma.playlist.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
          ...(parsed.data.description !== undefined
            ? { description: parsed.data.description || null }
            : {}),
          ...(parsed.data.isPublic !== undefined ? { isPublic: parsed.data.isPublic } : {}),
        },
      });

      return reply.send({ playlist: updated });
    },
  );

  // DELETE /api/playlists/:id — Xóa bộ sưu tập (chỉ chủ sở hữu)
  app.delete<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const existing = await prisma.playlist.findUnique({ where: { id: request.params.id } });
      if (!existing) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bộ sưu tập.' });
      }
      if (existing.userId !== request.authUser!.sub) {
        return reply.code(403).send({ error: 'Forbidden', message: 'Bạn không có quyền xóa bộ sưu tập này.' });
      }

      await prisma.playlist.delete({ where: { id: existing.id } });
      return reply.send({ ok: true });
    },
  );

  // POST /api/playlists/:id/movies — Thêm phim vào bộ sưu tập
  app.post<{ Params: { id: string } }>(
    '/:id/movies',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = addPlaylistMovieSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Thiếu mã phim hợp lệ.',
        });
      }

      const playlist = await prisma.playlist.findUnique({ where: { id: request.params.id } });
      if (!playlist) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bộ sưu tập.' });
      }
      if (playlist.userId !== request.authUser!.sub) {
        return reply.code(403).send({ error: 'Forbidden', message: 'Không có quyền chỉnh sửa bộ sưu tập này.' });
      }

      const movie = await prisma.movie.findUnique({
        where: { id: parsed.data.movieId },
        select: { id: true },
      });
      if (!movie) {
        return reply.code(404).send({ error: 'NotFound', message: 'Phim không tồn tại.' });
      }

      const count = await prisma.playlistItem.count({ where: { playlistId: playlist.id } });
      await prisma.$transaction([
        prisma.playlistItem.upsert({
          where: { playlistId_movieId: { playlistId: playlist.id, movieId: movie.id } },
          update: {},
          create: { playlistId: playlist.id, movieId: movie.id, position: count },
        }),
        prisma.playlist.update({
          where: { id: playlist.id },
          data: { updatedAt: new Date() },
        }),
      ]);

      return reply.code(201).send({ ok: true });
    },
  );

  // DELETE /api/playlists/:id/movies/:movieId — Gỡ phim khỏi bộ sưu tập
  app.delete<{ Params: { id: string; movieId: string } }>(
    '/:id/movies/:movieId',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const playlist = await prisma.playlist.findUnique({ where: { id: request.params.id } });
      if (!playlist) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bộ sưu tập.' });
      }
      if (playlist.userId !== request.authUser!.sub) {
        return reply.code(403).send({ error: 'Forbidden', message: 'Không có quyền chỉnh sửa bộ sưu tập này.' });
      }

      await prisma.playlistItem.deleteMany({
        where: { playlistId: playlist.id, movieId: request.params.movieId },
      });
      return reply.send({ ok: true });
    },
  );
}
