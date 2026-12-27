import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { env, isProd } from './config/env.js';
import { prisma } from './config/prisma.js';
import { apiCache } from './utils/cache.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { moviesRoutes } from './modules/movies/movies.routes.js';
import { historyRoutes } from './modules/history/history.routes.js';
import { watchlistRoutes } from './modules/watchlist/watchlist.routes.js';
import { catalogRoutes } from './modules/catalog/catalog.routes.js';
import { reviewsRoutes } from './modules/reviews/reviews.routes.js';
import { playlistsRoutes } from './modules/playlists/playlists.routes.js';
import { aiRoutes } from './modules/ai/ai.routes.js';
import { watchPartyRoutes } from './modules/watch-party/watch-party.routes.js';
import { observabilityRoutes } from './modules/observability/observability.routes.js';
import { captureSystemEvent, parseSentryDsn } from './utils/observability.js';

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: isProd ? 'info' : 'debug',
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    trustProxy: true,
    bodyLimit: 1_048_576, // 1MB max JSON payload against DoS
  });

  // Security headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options...)
  await app.register(helmet, {
    contentSecurityPolicy: false, // API server trả JSON; CSP chặt được đặt ở Frontend Next.js
  });

  // CORS chặt chẽ theo danh sách origin cho phép
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((s) => s.trim());
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
    credentials: true,
  });

  await app.register(cookie);

  // Global rate limit (bảo vệ chống DoS / spam cơ bản)
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  // Centralized error handler (không lộ stack trace ra ngoài ở production)
  app.setErrorHandler((error: unknown, request, reply) => {
    const errObj = error as { statusCode?: number; name?: string; message?: string };
    const statusCode = typeof errObj?.statusCode === 'number' ? errObj.statusCode : 500;

    if (statusCode >= 500) {
      app.log.error(error);
      void captureSystemEvent({
        level: 'ERROR',
        source: 'api',
        message: `${request.method} ${request.url} -> ${errObj?.message || 'InternalServerError'}`,
        meta: {
          statusCode,
          method: request.method,
          url: request.url,
        },
      });
    }

    return reply.code(statusCode).send({
      error: statusCode >= 500 ? 'InternalServerError' : errObj?.name || 'RequestError',
      message:
        statusCode >= 500 && isProd
          ? 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.'
          : errObj?.message || 'Đã xảy ra lỗi.',
    });
  });

  // Health check
  app.get('/api/health', async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return reply.send({
        status: 'ok',
        version: '3.0.0',
        runtime: process.env.VERCEL ? 'vercel-serverless' : 'node',
        cacheBackend: apiCache.backendName,
        sentryEnabled: Boolean(parseSentryDsn(env.SENTRY_DSN)),
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch {
      return reply.code(503).send({ status: 'degraded', database: 'disconnected' });
    }
  });

  // Domain API routes
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(moviesRoutes, { prefix: '/api/movies' });
  await app.register(historyRoutes, { prefix: '/api/history' });
  await app.register(watchlistRoutes, { prefix: '/api/watchlist' });
  await app.register(catalogRoutes, { prefix: '/api/catalog' });
  await app.register(reviewsRoutes, { prefix: '/api/reviews' });
  await app.register(playlistsRoutes, { prefix: '/api/playlists' });
  await app.register(aiRoutes, { prefix: '/api/ai' });
  await app.register(watchPartyRoutes, { prefix: '/api/watch-party' });
  await app.register(observabilityRoutes, { prefix: '/api' });

  return app;
}
