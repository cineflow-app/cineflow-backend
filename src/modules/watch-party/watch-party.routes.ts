import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { optionalAuth, requireAuth } from '../../middlewares/auth.js';
import {
  computeEffectivePlaybackTime,
  createPartySchema,
  sendPartyMessageSchema,
  syncPartySchema,
} from './watch-party.schema.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  const bytes = randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `CF-${suffix}`;
}

async function generateUniqueRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateRoomCode();
    const exists = await prisma.watchPartyRoom.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  return `CF-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export async function watchPartyRoutes(app: FastifyInstance) {
  // GET /api/watch-party/active — Danh sách phòng xem chung đang mở
  app.get('/active', async (_request, reply) => {
    const rooms = await prisma.watchPartyRoom.findMany({
      where: { isActive: true },
      include: {
        host: { select: { id: true, name: true } },
        movie: {
          select: {
            id: true,
            slug: true,
            title: true,
            posterUrl: true,
            backdropUrl: true,
            releaseYear: true,
            durationSeconds: true,
            rating: true,
          },
        },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 24,
    });

    const nowMs = Date.now();
    return reply.send({
      rooms: rooms.map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        isPlaying: r.isPlaying,
        playbackTime: r.playbackTime,
        effectivePlaybackTime: computeEffectivePlaybackTime(r, nowMs),
        lastSyncedAt: r.lastSyncedAt.toISOString(),
        isActive: r.isActive,
        createdAt: r.createdAt.toISOString(),
        host: r.host,
        movie: r.movie,
        messageCount: r._count.messages,
      })),
    });
  });

  // POST /api/watch-party — Tạo phòng xem chung mới (yêu cầu đăng nhập)
  app.post(
    '/',
    {
      preHandler: [requireAuth],
      config: { rateLimit: { max: 15, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = createPartySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Thông tin tạo phòng xem chung không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const [movie, hostUser] = await Promise.all([
        prisma.movie.findUnique({
          where: { id: parsed.data.movieId },
          include: { episodes: { orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }] } },
        }),
        prisma.user.findUnique({
          where: { id: request.authUser!.sub },
          select: { id: true, name: true },
        }),
      ]);

      if (!movie) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy bộ phim này.' });
      }

      const validEpisodeId =
        parsed.data.episodeId && movie.episodes.some((e) => e.id === parsed.data.episodeId)
          ? parsed.data.episodeId
          : movie.episodes[0]?.id ?? null;

      const code = await generateUniqueRoomCode();
      const roomTitle = parsed.data.title || `Xem chung: ${movie.title}`.slice(0, 80);

      const room = await prisma.watchPartyRoom.create({
        data: {
          code,
          title: roomTitle,
          hostId: request.authUser!.sub,
          movieId: movie.id,
          episodeId: validEpisodeId,
          isPlaying: false,
          playbackTime: 0,
          messages: {
            create: {
              userId: request.authUser!.sub,
              senderName: hostUser?.name || 'Host',
              content: `${hostUser?.name || 'Host'} đã tạo phòng xem chung "${roomTitle}". Mời bạn bè vào bằng mã ${code}!`,
              kind: 'SYSTEM',
            },
          },
        },
        include: {
          host: { select: { id: true, name: true } },
          movie: {
            include: {
              genres: { include: { genre: true } },
              episodes: { orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }] },
            },
          },
        },
      });

      return reply.code(201).send({
        room: {
          id: room.id,
          code: room.code,
          title: room.title,
          episodeId: room.episodeId,
          isPlaying: room.isPlaying,
          playbackTime: room.playbackTime,
          effectivePlaybackTime: 0,
          lastSyncedAt: room.lastSyncedAt.toISOString(),
          isActive: room.isActive,
          isHost: true,
          host: room.host,
          movie: {
            ...room.movie,
            genres: room.movie.genres.map((g) => g.genre),
          },
          episodes: room.movie.episodes,
        },
      });
    },
  );

  // GET /api/watch-party/:code — Lấy trạng thái đồng bộ & tin nhắn phòng (hỗ trợ polling ?after=ISO)
  app.get<{ Params: { code: string }; Querystring: { after?: string } }>(
    '/:code',
    { preHandler: [optionalAuth] },
    async (request, reply) => {
      const code = normalizeCode(request.params.code);
      const room = await prisma.watchPartyRoom.findUnique({
        where: { code },
        include: {
          host: { select: { id: true, name: true } },
          movie: {
            include: {
              genres: { include: { genre: true } },
              episodes: { orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }] },
            },
          },
        },
      });

      if (!room) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Không tìm thấy phòng xem chung với mã này.',
        });
      }

      const afterDate = request.query.after ? new Date(request.query.after) : null;
      const validAfter = afterDate && !Number.isNaN(afterDate.getTime()) ? afterDate : null;

      const messages = await prisma.watchPartyMessage.findMany({
        where: {
          roomId: room.id,
          ...(validAfter ? { createdAt: { gt: validAfter } } : {}),
        },
        orderBy: { createdAt: 'asc' },
        take: validAfter ? 50 : 80,
      });

      const nowMs = Date.now();
      const isHost = Boolean(
        request.authUser &&
          (request.authUser.sub === room.hostId || request.authUser.role === 'ADMIN'),
      );

      return reply.send({
        room: {
          id: room.id,
          code: room.code,
          title: room.title,
          episodeId: room.episodeId,
          isPlaying: room.isPlaying,
          playbackTime: room.playbackTime,
          effectivePlaybackTime: computeEffectivePlaybackTime(room, nowMs),
          lastSyncedAt: room.lastSyncedAt.toISOString(),
          isActive: room.isActive,
          isHost,
          host: room.host,
          movie: {
            ...room.movie,
            genres: room.movie.genres.map((g) => g.genre),
          },
          episodes: room.movie.episodes,
        },
        messages: messages.map((m) => ({
          id: m.id,
          userId: m.userId,
          senderName: m.senderName,
          content: m.content,
          kind: m.kind,
          createdAt: m.createdAt.toISOString(),
        })),
        serverTime: new Date(nowMs).toISOString(),
      });
    },
  );

  // PATCH /api/watch-party/:code/sync — Host đồng bộ play/pause/seek/tập phim
  app.patch<{ Params: { code: string } }>(
    '/:code/sync',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = syncPartySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Dữ liệu đồng bộ phát không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const code = normalizeCode(request.params.code);
      const room = await prisma.watchPartyRoom.findUnique({ where: { code } });
      if (!room || !room.isActive) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Phòng xem chung không tồn tại hoặc đã kết thúc.',
        });
      }

      if (room.hostId !== request.authUser!.sub && request.authUser!.role !== 'ADMIN') {
        return reply.code(403).send({
          error: 'Forbidden',
          message: 'Chỉ chủ phòng (Host) mới có quyền điều khiển đồng bộ phát.',
        });
      }

      const now = new Date();
      const updated = await prisma.watchPartyRoom.update({
        where: { id: room.id },
        data: {
          isPlaying: parsed.data.isPlaying,
          playbackTime: parsed.data.playbackTime,
          ...(parsed.data.episodeId !== undefined ? { episodeId: parsed.data.episodeId } : {}),
          lastSyncedAt: now,
        },
      });

      if (parsed.data.announce) {
        await prisma.watchPartyMessage.create({
          data: {
            roomId: room.id,
            userId: request.authUser!.sub,
            senderName: 'Hệ thống',
            content: parsed.data.announce,
            kind: 'SYSTEM',
          },
        });
      }

      return reply.send({
        sync: {
          isPlaying: updated.isPlaying,
          playbackTime: updated.playbackTime,
          effectivePlaybackTime: updated.playbackTime,
          episodeId: updated.episodeId,
          lastSyncedAt: updated.lastSyncedAt.toISOString(),
        },
      });
    },
  );

  // POST /api/watch-party/:code/messages — Gửi tin nhắn chat hoặc biểu cảm realtime
  app.post<{ Params: { code: string } }>(
    '/:code/messages',
    {
      preHandler: [requireAuth],
      config: { rateLimit: { max: 40, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = sendPartyMessageSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Tin nhắn không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const code = normalizeCode(request.params.code);
      const [room, user] = await Promise.all([
        prisma.watchPartyRoom.findUnique({ where: { code }, select: { id: true, isActive: true } }),
        prisma.user.findUnique({ where: { id: request.authUser!.sub }, select: { name: true } }),
      ]);

      if (!room || !room.isActive) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Phòng xem chung không tồn tại hoặc đã kết thúc.',
        });
      }

      const message = await prisma.watchPartyMessage.create({
        data: {
          roomId: room.id,
          userId: request.authUser!.sub,
          senderName: user?.name || 'Thành viên',
          content: parsed.data.content,
          kind: parsed.data.kind,
        },
      });

      return reply.code(201).send({
        message: {
          id: message.id,
          userId: message.userId,
          senderName: message.senderName,
          content: message.content,
          kind: message.kind,
          createdAt: message.createdAt.toISOString(),
        },
      });
    },
  );

  // DELETE /api/watch-party/:code — Host kết thúc phòng xem chung
  app.delete<{ Params: { code: string } }>(
    '/:code',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const code = normalizeCode(request.params.code);
      const room = await prisma.watchPartyRoom.findUnique({ where: { code } });
      if (!room) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phòng.' });
      }

      if (room.hostId !== request.authUser!.sub && request.authUser!.role !== 'ADMIN') {
        return reply.code(403).send({
          error: 'Forbidden',
          message: 'Chỉ chủ phòng hoặc Quản trị viên mới có thể đóng phòng.',
        });
      }

      await prisma.$transaction([
        prisma.watchPartyRoom.update({
          where: { id: room.id },
          data: { isActive: false, isPlaying: false },
        }),
        prisma.watchPartyMessage.create({
          data: {
            roomId: room.id,
            userId: request.authUser!.sub,
            senderName: 'Hệ thống',
            content: 'Chủ phòng đã kết thúc buổi xem chung. Hẹn gặp lại bạn ở phòng khác!',
            kind: 'SYSTEM',
          },
        }),
      ]);

      return reply.send({ ok: true });
    },
  );
}
