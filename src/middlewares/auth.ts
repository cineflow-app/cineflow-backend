import type { FastifyReply, FastifyRequest } from 'fastify';
import { ACCESS_COOKIE, verifyAccessToken, type AccessTokenPayload } from '../utils/security.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AccessTokenPayload;
  }
}

function extractAccessToken(request: FastifyRequest): string | undefined {
  const cookieToken = request.cookies?.[ACCESS_COOKIE];
  if (cookieToken) return cookieToken;

  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

export async function optionalAuth(request: FastifyRequest): Promise<void> {
  const token = extractAccessToken(request);
  if (!token) return;
  const payload = verifyAccessToken(token);
  if (payload) {
    request.authUser = payload;
  }
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = extractAccessToken(request);
  if (!token) {
    return reply.code(401).send({ error: 'Unauthorized', message: 'Vui lòng đăng nhập để tiếp tục.' });
  }

  const payload = verifyAccessToken(token);
  if (!payload) {
    return reply.code(401).send({ error: 'Unauthorized', message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
  }

  request.authUser = payload;
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(request, reply);
  if (reply.sent) return;

  if (request.authUser?.role !== 'ADMIN') {
    return reply.code(403).send({ error: 'Forbidden', message: 'Bạn không có quyền quản trị viên.' });
  }
}
