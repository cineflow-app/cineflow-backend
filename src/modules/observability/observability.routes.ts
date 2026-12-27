import type { FastifyInstance } from 'fastify';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { optionalAuth, requireAdmin } from '../../middlewares/auth.js';
import { apiCache } from '../../utils/cache.js';
import {
  captureSystemEvent,
  isCronAuthorized,
  parseSentryDsn,
} from '../../utils/observability.js';
import { checkStreamHealth } from '../../utils/stream-health.js';

export async function observabilityRoutes(app: FastifyInstance) {
  // GET /api/cron/stream-health — Chạy định kỳ bởi Vercel Cron (Bearer CRON_SECRET) hoặc Admin thủ công
  app.get<{ Querystring: { limit?: string } }>(
    '/cron/stream-health',
    { preHandler: [optionalAuth] },
    async (request, reply) => {
      const hasCronToken = isCronAuthorized(request.headers.authorization);
      const isAdminUser = request.authUser?.role === 'ADMIN';

      if (!hasCronToken && !isAdminUser) {
        return reply.code(401).send({
          error: 'Unauthorized',
          message: 'Cần mã CRON_SECRET hợp lệ hoặc tài khoản quản trị viên.',
        });
      }

      const rawLimit = Number(request.query.limit ?? 12);
      const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.floor(rawLimit))) : 12;
      const startedAt = Date.now();

      const movies = await prisma.movie.findMany({
        where: { isPublished: true },
        orderBy: [{ viewCount: 'desc' }, { updatedAt: 'desc' }],
        take: limit,
        select: { id: true, slug: true, title: true, streamUrl: true },
      });

      const results = await Promise.all(
        movies.map(async (m) => {
          const check = await checkStreamHealth(m.streamUrl);
          const ok = check.status === 'healthy' || check.status === 'degraded';
          return {
            movieId: m.id,
            slug: m.slug,
            title: m.title,
            ok,
            status: check.status,
            statusCode: check.httpStatus,
            latencyMs: check.latencyMs,
            kind: check.streamType,
            reason: check.reason,
          };
        }),
      );

      const healthy = results.filter((r) => r.ok).length;
      const unhealthy = results.length - healthy;
      const durationMs = Date.now() - startedAt;

      await captureSystemEvent({
        level: unhealthy > 0 ? 'WARN' : 'INFO',
        source: 'cron:stream-health',
        message: `Quét định kỳ ${results.length} luồng phát: ${healthy} ổn định, ${unhealthy} lỗi (${durationMs}ms).`,
        meta: {
          triggeredBy: hasCronToken ? 'vercel-cron' : request.authUser?.email || 'admin',
          checked: results.length,
          healthy,
          unhealthy,
          durationMs,
          brokenSlugs: results.filter((r) => !r.ok).map((r) => r.slug),
        },
      });

      return reply.send({
        ok: true,
        checked: results.length,
        healthy,
        unhealthy,
        durationMs,
        results,
      });
    },
  );

  // GET /api/observability/summary — Bảng giám sát hệ thống & nhật ký lỗi dành cho Admin
  app.get<{ Querystring: { level?: string; limit?: string } }>(
    '/observability/summary',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const dbStart = Date.now();
      await prisma.$queryRaw`SELECT 1`;
      const dbLatencyMs = Date.now() - dbStart;

      const rawLimit = Number(request.query.limit ?? 30);
      const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(5, Math.floor(rawLimit))) : 30;
      const levelFilter =
        request.query.level && ['INFO', 'WARN', 'ERROR'].includes(request.query.level.toUpperCase())
          ? request.query.level.toUpperCase()
          : undefined;

      const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const [logs, counts24h, lastCron] = await Promise.all([
        prisma.systemLog.findMany({
          where: levelFilter ? { level: levelFilter } : undefined,
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
        prisma.systemLog.groupBy({
          by: ['level'],
          where: { createdAt: { gte: last24h } },
          _count: { level: true },
        }),
        prisma.systemLog.findFirst({
          where: { source: 'cron:stream-health' },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const countMap = new Map(counts24h.map((c) => [c.level, c._count.level]));

      return reply.send({
        runtime: {
          version: '2.7.0',
          nodeEnv: env.NODE_ENV,
          platform: process.env.VERCEL ? 'vercel-serverless' : 'node',
          dbLatencyMs,
          cacheBackend: apiCache.backendName,
          sentryEnabled: Boolean(parseSentryDsn(env.SENTRY_DSN)),
          cronSecretConfigured: Boolean(env.CRON_SECRET),
          cronSchedule: '0 3 * * * (03:00 UTC hàng ngày)',
        },
        stats24h: {
          info: countMap.get('INFO') ?? 0,
          warn: countMap.get('WARN') ?? 0,
          error: countMap.get('ERROR') ?? 0,
        },
        lastCron: lastCron
          ? {
              id: lastCron.id,
              level: lastCron.level,
              message: lastCron.message,
              createdAt: lastCron.createdAt,
              meta: lastCron.metaJson ? safeParseJson(lastCron.metaJson) : null,
            }
          : null,
        logs: logs.map((l) => ({
          id: l.id,
          level: l.level,
          source: l.source,
          message: l.message,
          meta: l.metaJson ? safeParseJson(l.metaJson) : null,
          createdAt: l.createdAt,
        })),
      });
    },
  );

  // DELETE /api/observability/logs — Xóa nhật ký hệ thống cũ (Admin)
  app.delete('/observability/logs', { preHandler: [requireAdmin] }, async (_request, reply) => {
    const result = await prisma.systemLog.deleteMany({});
    return reply.send({ ok: true, deletedCount: result.count });
  });
}

function safeParseJson(raw: string): Record<string, unknown> | null {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}
