import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middlewares/auth.js';
import {
  clearAuthCookies,
  hashPassword,
  hashToken,
  REFRESH_COOKIE,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../utils/security.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from './auth.schema.js';

export async function authRoutes(app: FastifyInstance) {
  // POST /api/auth/register
  app.post(
    '/register',
    {
      config: {
        rateLimit: { max: 10, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const parsed = registerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Dữ liệu đăng ký không hợp lệ.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { email, name, password } = parsed.data;
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return reply.code(409).send({
          error: 'Conflict',
          message: 'Email này đã được sử dụng.',
        });
      }

      const passwordHash = await hashPassword(password);
      const user = await prisma.user.create({
        data: { email, name, passwordHash },
        select: { id: true, email: true, name: true, role: true, createdAt: true },
      });

      const accessToken = signAccessToken({ sub: user.id, email: user.email, role: user.role });
      const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(refreshToken),
          expiresAt,
          userAgent: request.headers['user-agent']?.slice(0, 255),
          ipAddress: request.ip,
        },
      });

      setAuthCookies(reply, accessToken, refreshToken);
      return reply.code(201).send({ user });
    },
  );

  // POST /api/auth/login
  app.post(
    '/login',
    {
      config: {
        rateLimit: { max: 10, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Email hoặc mật khẩu không hợp lệ.',
        });
      }

      const { email, password } = parsed.data;
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
          message: 'Email hoặc mật khẩu không đúng.',
        });
      }

      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) {
        return reply.code(401).send({
          error: 'Unauthorized',
          message: 'Email hoặc mật khẩu không đúng.',
        });
      }

      const accessToken = signAccessToken({ sub: user.id, email: user.email, role: user.role });
      const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(refreshToken),
          expiresAt,
          userAgent: request.headers['user-agent']?.slice(0, 255),
          ipAddress: request.ip,
        },
      });

      setAuthCookies(reply, accessToken, refreshToken);
      return reply.send({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.createdAt,
        },
      });
    },
  );

  // POST /api/auth/refresh (Refresh Token Rotation + Reuse Detection)
  app.post(
    '/refresh',
    {
      config: {
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const rawToken = request.cookies?.[REFRESH_COOKIE];
      if (!rawToken) {
        return reply.code(401).send({ error: 'Unauthorized', message: 'Thiếu refresh token.' });
      }

      const payload = verifyRefreshToken(rawToken);
      if (!payload) {
        clearAuthCookies(reply);
        return reply.code(401).send({ error: 'Unauthorized', message: 'Refresh token không hợp lệ.' });
      }

      const tokenHash = hashToken(rawToken);
      const stored = await prisma.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      // Nếu token đã từng bị thu hồi mà vẫn bị gửi lại -> nghi vấn bị đánh cắp, thu hồi toàn bộ phiên
      if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
        if (stored?.revokedAt) {
          await prisma.refreshToken.updateMany({
            where: { userId: stored.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        clearAuthCookies(reply);
        return reply.code(401).send({ error: 'Unauthorized', message: 'Phiên đăng nhập không còn hiệu lực.' });
      }

      // Xoay vòng token: thu hồi token cũ, cấp cặp token mới
      const newAccessToken = signAccessToken({
        sub: stored.user.id,
        email: stored.user.email,
        role: stored.user.role,
      });
      const { token: newRefreshToken, expiresAt } = signRefreshToken(stored.user.id);

      await prisma.$transaction([
        prisma.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        }),
        prisma.refreshToken.create({
          data: {
            userId: stored.user.id,
            tokenHash: hashToken(newRefreshToken),
            expiresAt,
            userAgent: request.headers['user-agent']?.slice(0, 255),
            ipAddress: request.ip,
          },
        }),
      ]);

      setAuthCookies(reply, newAccessToken, newRefreshToken);
      return reply.send({
        user: {
          id: stored.user.id,
          email: stored.user.email,
          name: stored.user.name,
          role: stored.user.role,
        },
      });
    },
  );

  // POST /api/auth/logout
  app.post('/logout', async (request, reply) => {
    const rawToken = request.cookies?.[REFRESH_COOKIE];
    if (rawToken) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearAuthCookies(reply);
    return reply.send({ ok: true });
  });

  // GET /api/auth/me
  app.get('/me', { preHandler: [requireAuth] }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.authUser!.sub },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });

    if (!user) {
      clearAuthCookies(reply);
      return reply.code(401).send({ error: 'Unauthorized', message: 'Tài khoản không tồn tại.' });
    }

    return reply.send({ user });
  });

  // PATCH /api/auth/profile — Cập nhật tên hiển thị
  app.patch('/profile', { preHandler: [requireAuth] }, async (request, reply) => {
    const parsed = updateProfileSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Tên hiển thị không hợp lệ.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const user = await prisma.user.update({
      where: { id: request.authUser!.sub },
      data: { name: parsed.data.name },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });

    return reply.send({ user });
  });

  // POST /api/auth/change-password — Đổi mật khẩu & thu hồi các phiên khác
  app.post(
    '/change-password',
    {
      preHandler: [requireAuth],
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = changePasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Mật khẩu mới chưa đạt yêu cầu bảo mật.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const user = await prisma.user.findUnique({ where: { id: request.authUser!.sub } });
      if (!user) {
        return reply.code(404).send({ error: 'NotFound', message: 'Tài khoản không tồn tại.' });
      }

      const ok = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
      if (!ok) {
        return reply.code(400).send({
          error: 'InvalidPassword',
          message: 'Mật khẩu hiện tại không đúng.',
        });
      }

      const newHash = await hashPassword(parsed.data.newPassword);
      const currentRaw = request.cookies?.[REFRESH_COOKIE];
      const currentHash = currentRaw ? hashToken(currentRaw) : null;

      await prisma.$transaction([
        prisma.user.update({
          where: { id: user.id },
          data: { passwordHash: newHash },
        }),
        prisma.refreshToken.updateMany({
          where: {
            userId: user.id,
            revokedAt: null,
            ...(currentHash ? { NOT: { tokenHash: currentHash } } : {}),
          },
          data: { revokedAt: new Date() },
        }),
      ]);

      return reply.send({ ok: true, message: 'Đổi mật khẩu thành công.' });
    },
  );

  // GET /api/auth/sessions — Liệt kê các thiết bị đang đăng nhập
  app.get('/sessions', { preHandler: [requireAuth] }, async (request, reply) => {
    const currentRaw = request.cookies?.[REFRESH_COOKIE];
    const currentHash = currentRaw ? hashToken(currentRaw) : null;

    const tokens = await prisma.refreshToken.findMany({
      where: {
        userId: request.authUser!.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
        tokenHash: true,
      },
    });

    return reply.send({
      sessions: tokens.map((t) => ({
        id: t.id,
        userAgent: t.userAgent || 'Trình duyệt không xác định',
        ipAddress: t.ipAddress || 'Ẩn',
        createdAt: t.createdAt,
        expiresAt: t.expiresAt,
        isCurrent: Boolean(currentHash && t.tokenHash === currentHash),
      })),
    });
  });

  // DELETE /api/auth/sessions/:id — Đăng xuất từ xa 1 thiết bị
  app.delete<{ Params: { id: string } }>(
    '/sessions/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const updated = await prisma.refreshToken.updateMany({
        where: {
          id: request.params.id,
          userId: request.authUser!.sub,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      if (updated.count === 0) {
        return reply.code(404).send({ error: 'NotFound', message: 'Không tìm thấy phiên đăng nhập.' });
      }
      return reply.send({ ok: true });
    },
  );

  // DELETE /api/auth/sessions — Đăng xuất tất cả các thiết bị khác
  app.delete('/sessions', { preHandler: [requireAuth] }, async (request, reply) => {
    const currentRaw = request.cookies?.[REFRESH_COOKIE];
    const currentHash = currentRaw ? hashToken(currentRaw) : null;

    const result = await prisma.refreshToken.updateMany({
      where: {
        userId: request.authUser!.sub,
        revokedAt: null,
        ...(currentHash ? { NOT: { tokenHash: currentHash } } : {}),
      },
      data: { revokedAt: new Date() },
    });

    return reply.send({ ok: true, revokedCount: result.count });
  });
}
