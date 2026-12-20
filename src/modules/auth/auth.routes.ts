import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { env, isProd } from '../../config/env.js';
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
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from './auth.schema.js';
import { sendPasswordResetEmail } from '../../utils/email.js';

function isStateMatch(expected: string | undefined, actual: string | undefined): boolean {
  if (!expected || !actual) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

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

  // GET /api/auth/providers — Kiểm tra các phương thức đăng nhập OAuth & khôi phục email đã cấu hình
  app.get('/providers', async (_request, reply) => {
    return reply.send({
      google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
      emailReset: Boolean(env.RESEND_API_KEY),
      demo: true,
    });
  });

  // POST /api/auth/forgot-password — Yêu cầu gửi liên kết đặt lại mật khẩu (chống User Enumeration)
  app.post(
    '/forgot-password',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = forgotPasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Vui lòng nhập địa chỉ email hợp lệ.',
        });
      }

      const email = parsed.data.email;
      const safeResponse = {
        ok: true,
        emailConfigured: Boolean(env.RESEND_API_KEY),
        message:
          'Nếu email tồn tại trong hệ thống CineFlow, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu (hiệu lực 15 phút).',
      };

      // Protect demo account from password-reset takeover
      if (email === 'demo@cineflow.local') {
        return reply.send(safeResponse);
      }

      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true },
      });

      if (!user) {
        return reply.send(safeResponse);
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await prisma.$transaction([
        prisma.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        }),
        prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
        }),
      ]);

      const resetUrl = `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const emailResult = await sendPasswordResetEmail({
        to: user.email,
        userName: user.name,
        resetUrl,
        expiresMinutes: 15,
      });

      if (!emailResult.delivered) {
        app.log.warn(
          { provider: emailResult.provider, reason: emailResult.reason },
          'Password reset email was not delivered',
        );
      }

      return reply.send(safeResponse);
    },
  );

  // POST /api/auth/reset-password — Xác nhận token & cập nhật mật khẩu mới (thu hồi toàn bộ phiên cũ)
  app.post(
    '/reset-password',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = resetPasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Mã khôi phục hoặc mật khẩu mới chưa đạt yêu cầu bảo mật.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const tokenHash = hashToken(parsed.data.token);
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
      });

      if (!record || record.usedAt || record.expiresAt < new Date()) {
        return reply.code(400).send({
          error: 'InvalidToken',
          message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
        });
      }

      const newHash = await hashPassword(parsed.data.newPassword);
      const now = new Date();

      await prisma.$transaction([
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash: newHash },
        }),
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: now },
        }),
        prisma.refreshToken.updateMany({
          where: { userId: record.userId, revokedAt: null },
          data: { revokedAt: now },
        }),
      ]);

      clearAuthCookies(reply);
      return reply.send({
        ok: true,
        message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới.',
      });
    },
  );

  // POST /api/auth/demo — Đăng nhập nhanh 1 chạm bằng tài khoản Demo thật
  app.post(
    '/demo',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const demoEmail = 'demo@cineflow.local';
      let user = await prisma.user.findUnique({ where: { email: demoEmail } });
      if (!user) {
        const passwordHash = await hashPassword('Demo@123456');
        user = await prisma.user.create({
          data: { email: demoEmail, name: 'Demo User', passwordHash },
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

  const OAUTH_STATE_COOKIE = 'cf_oauth_state';
  function getAppBaseUrl() {
    return (env.CORS_ORIGIN.split(',')[0]?.trim() || env.APP_URL || 'http://localhost:3000').replace(
      /\/+$/,
      '',
    );
  }

  // GET /api/auth/oauth/google — Bắt đầu đăng nhập Google OAuth 2.0
  app.get('/oauth/google', async (_request, reply) => {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return reply.redirect(`${getAppBaseUrl()}/login?error=google_not_configured`);
    }
    const state = crypto.randomBytes(24).toString('hex');
    reply.setCookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });
    const redirectUri = `${getAppBaseUrl()}/api/auth/oauth/google/callback`;
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    return reply.redirect(url.toString());
  });

  // GET /api/auth/oauth/google/callback
  app.get<{ Querystring: { code?: string; state?: string } }>(
    '/oauth/google/callback',
    async (request, reply) => {
      const baseUrl = getAppBaseUrl();
      const { code, state } = request.query;
      const savedState = request.cookies?.[OAUTH_STATE_COOKIE];
      reply.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

      if (!code || !isStateMatch(savedState, state)) {
        return reply.redirect(`${baseUrl}/login?error=oauth_state_invalid`);
      }

      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: `${baseUrl}/api/auth/oauth/google/callback`,
            grant_type: 'authorization_code',
          }),
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (!tokenData.access_token) {
          return reply.redirect(`${baseUrl}/login?error=oauth_failed`);
        }

        const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const profile = (await profileRes.json()) as {
          email?: string;
          email_verified?: boolean;
          name?: string;
        };
        if (!profile.email || profile.email_verified === false) {
          return reply.redirect(`${baseUrl}/login?error=oauth_no_email`);
        }

        const email = profile.email.toLowerCase();
        let user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
          const randomPass = crypto.randomBytes(24).toString('hex') + 'Aa1';
          user = await prisma.user.create({
            data: {
              email,
              name: (profile.name || email.split('@')[0]).slice(0, 80),
              passwordHash: await hashPassword(randomPass),
            },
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
        return reply.redirect(`${baseUrl}/`);
      } catch {
        return reply.redirect(`${baseUrl}/login?error=oauth_failed`);
      }
    },
  );

  // GET /api/auth/oauth/github — Bắt đầu đăng nhập GitHub OAuth 2.0
  app.get('/oauth/github', async (_request, reply) => {
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      return reply.redirect(`${getAppBaseUrl()}/login?error=github_not_configured`);
    }
    const state = crypto.randomBytes(24).toString('hex');
    reply.setCookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });
    const redirectUri = `${getAppBaseUrl()}/api/auth/oauth/github/callback`;
    const url = new URL('https://github.com/login/oauth/authorize');
    url.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('scope', 'read:user user:email');
    url.searchParams.set('state', state);
    return reply.redirect(url.toString());
  });

  // GET /api/auth/oauth/github/callback
  app.get<{ Querystring: { code?: string; state?: string } }>(
    '/oauth/github/callback',
    async (request, reply) => {
      const baseUrl = getAppBaseUrl();
      const { code, state } = request.query;
      const savedState = request.cookies?.[OAUTH_STATE_COOKIE];
      reply.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

      if (!code || !isStateMatch(savedState, state)) {
        return reply.redirect(`${baseUrl}/login?error=oauth_state_invalid`);
      }

      try {
        const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
            redirect_uri: `${baseUrl}/api/auth/oauth/github/callback`,
          }),
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (!tokenData.access_token) {
          return reply.redirect(`${baseUrl}/login?error=oauth_failed`);
        }

        const headers = {
          Authorization: `Bearer ${tokenData.access_token}`,
          'User-Agent': 'CineFlow/2.0',
          Accept: 'application/json',
        };
        const [userRes, emailsRes] = await Promise.all([
          fetch('https://api.github.com/user', { headers }),
          fetch('https://api.github.com/user/emails', { headers }),
        ]);
        const ghUser = (await userRes.json()) as { name?: string; login?: string; email?: string };
        const ghEmails = (await emailsRes.json()) as Array<{
          email: string;
          primary?: boolean;
          verified?: boolean;
        }>;
        const primaryEmail =
          Array.isArray(ghEmails)
            ? ghEmails.find((e) => e.primary && e.verified)?.email ||
              ghEmails.find((e) => e.verified)?.email
            : null;
        const email = (primaryEmail || ghUser.email || '').toLowerCase();
        if (!email) {
          return reply.redirect(`${baseUrl}/login?error=oauth_no_email`);
        }

        let user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
          const randomPass = crypto.randomBytes(24).toString('hex') + 'Aa1';
          user = await prisma.user.create({
            data: {
              email,
              name: (ghUser.name || ghUser.login || email.split('@')[0]).slice(0, 80),
              passwordHash: await hashPassword(randomPass),
            },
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
        return reply.redirect(`${baseUrl}/`);
      } catch {
        return reply.redirect(`${baseUrl}/login?error=oauth_failed`);
      }
    },
  );
}
