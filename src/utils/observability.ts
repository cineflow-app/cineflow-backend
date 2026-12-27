import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';

export type SystemLogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface ParsedSentryDsn {
  envelopeUrl: string;
  publicKey: string;
  projectId: string;
}

export function parseSentryDsn(dsn: string): ParsedSentryDsn | null {
  if (!dsn || !dsn.trim()) return null;
  try {
    const parsed = new URL(dsn.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const publicKey = parsed.username;
    const segments = parsed.pathname.split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!publicKey || !projectId || !/^\d+$/.test(projectId)) return null;
    const prefix = segments.length > 0 ? `/${segments.join('/')}` : '';
    const envelopeUrl = `${parsed.protocol}//${parsed.host}${prefix}/api/${projectId}/envelope/`;
    return { envelopeUrl, publicKey, projectId };
  } catch {
    return null;
  }
}

export function isCronAuthorized(
  authHeader: string | undefined,
  expectedSecret: string = env.CRON_SECRET,
): boolean {
  if (!expectedSecret || !authHeader) return false;
  const prefix = 'Bearer ';
  if (!authHeader.startsWith(prefix)) return false;
  const provided = authHeader.slice(prefix.length).trim();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedSecret, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function forwardErrorToSentry(
  payload: {
    source: string;
    message: string;
    meta?: Record<string, unknown>;
  },
  dsn: string = env.SENTRY_DSN,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const parsed = parseSentryDsn(dsn);
  if (!parsed) return false;

  const eventId = crypto.randomBytes(16).toString('hex');
  const header = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn: dsn.trim(),
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const eventBody = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    level: 'error',
    platform: 'node',
    environment: env.NODE_ENV,
    release: 'cineflow-backend@2.7.0',
    logger: payload.source,
    message: { formatted: payload.message.slice(0, 500) },
    extra: payload.meta ?? {},
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetchImpl(parsed.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=cineflow/2.7.0, sentry_key=${parsed.publicKey}`,
      },
      body: `${header}\n${itemHeader}\n${eventBody}`,
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function captureSystemEvent(input: {
  level: SystemLogLevel;
  source: string;
  message: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const safeMessage = input.message.slice(0, 500);
  let metaJson: string | null = null;
  if (input.meta) {
    try {
      metaJson = JSON.stringify(input.meta).slice(0, 2000);
    } catch {
      metaJson = null;
    }
  }

  try {
    await prisma.systemLog.create({
      data: {
        level: input.level,
        source: input.source.slice(0, 80),
        message: safeMessage,
        metaJson,
      },
    });
  } catch {
    // Logging must never crash primary API flow
  }

  if (input.level === 'ERROR' && env.SENTRY_DSN) {
    await forwardErrorToSentry({
      source: input.source,
      message: safeMessage,
      meta: input.meta,
    });
  }
}
