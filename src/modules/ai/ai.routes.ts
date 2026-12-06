import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { apiCache } from '../../utils/cache.js';
import {
  generateAiReply,
  rankMoviesForPrompt,
  type AiCatalogMovie,
} from './ai.service.js';

const aiChatBodySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập câu hỏi hoặc thể loại phim bạn muốn tìm.')
    .max(400, 'Tin nhắn tối đa 400 ký tự.')
    .transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, ' ').trim()),
});

export async function aiRoutes(app: FastifyInstance) {
  // POST /api/ai/chat — Trợ lý chọn phim CineFlow AI (RAG trực tiếp trên Neon DB + tùy chọn Gemini)
  app.post(
    '/chat',
    {
      config: {
        rateLimit: {
          max: 25,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const parsed = aiChatBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message || 'Tin nhắn không hợp lệ.',
        });
      }

      const catalog = await apiCache.getOrFetch<AiCatalogMovie[]>(
        'ai:catalog:published',
        async () => {
          const rows = await prisma.movie.findMany({
            where: { isPublished: true },
            include: { genres: { include: { genre: true } } },
            orderBy: [{ releaseYear: 'desc' }, { rating: 'desc' }],
            take: 150,
          });
          return rows.map((m) => ({
            id: m.id,
            slug: m.slug,
            title: m.title,
            description: m.description,
            releaseYear: m.releaseYear,
            durationSeconds: m.durationSeconds,
            posterUrl: m.posterUrl,
            rating: m.rating,
            isSeries: m.isSeries,
            genres: m.genres.map((g) => ({ slug: g.genre.slug, name: g.genre.name })),
          }));
        },
        60_000,
        300_000,
      );

      const { matchedLabel, recommendations } = rankMoviesForPrompt(parsed.data.message, catalog, 4);
      const { reply: replyText, provider } = await generateAiReply({
        prompt: parsed.data.message,
        matchedLabel,
        recommendations,
      });

      return reply.send({
        reply: replyText,
        provider,
        recommendations,
      });
    },
  );
}
