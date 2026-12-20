export type StreamType = 'hls' | 'mp4' | 'youtube' | 'other';
export type StreamHealthStatus = 'healthy' | 'degraded' | 'broken' | 'blocked';

export interface StreamHealthResult {
  url: string;
  streamType: StreamType;
  status: StreamHealthStatus;
  httpStatus: number | null;
  latencyMs: number;
  checkedAt: string;
  reason?: string;
}

const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./,
];

/**
 * OWASP SSRF guard: only allow public http(s) hosts.
 * Blocks localhost, private IPv4/IPv6 ranges, metadata endpoints, and internal domains.
 */
export function isSafePublicStreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;

    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '::' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost')
    ) {
      return false;
    }

    // Block IPv6 private/link-local/ULA addresses
    if (host.includes(':')) {
      if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(host) || host.startsWith('::ffff:')) {
        return false;
      }
    }

    // Block private IPv4 addresses
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      if (PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host))) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

export function detectStreamType(rawUrl: string): StreamType {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      return 'youtube';
    }
    if (pathname.endsWith('.m3u8') || rawUrl.toLowerCase().includes('.m3u8')) {
      return 'hls';
    }
    if (pathname.endsWith('.mp4') || pathname.endsWith('.webm') || pathname.endsWith('.mkv')) {
      return 'mp4';
    }
    return 'other';
  } catch {
    return 'other';
  }
}

export async function checkStreamHealth(
  rawUrl: string,
  timeoutMs = 5000,
  fetchImpl: typeof fetch = fetch,
): Promise<StreamHealthResult> {
  const checkedAt = new Date().toISOString();
  const streamType = detectStreamType(rawUrl);

  if (!isSafePublicStreamUrl(rawUrl)) {
    return {
      url: rawUrl,
      streamType,
      status: 'blocked',
      httpStatus: null,
      latencyMs: 0,
      checkedAt,
      reason: 'URL không hợp lệ hoặc bị chặn bởi chính sách bảo mật SSRF.',
    };
  }

  const probeUrl =
    streamType === 'youtube'
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`
      : rawUrl;

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const method = streamType === 'youtube' ? 'GET' : 'HEAD';
    let res = await fetchImpl(probeUrl, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'CineFlow-StreamChecker/2.3',
      },
    });

    // Some CDNs reject HEAD with 403/405/501 — retry lightweight Range GET
    if (method === 'HEAD' && (res.status === 403 || res.status === 405 || res.status === 501)) {
      res = await fetchImpl(probeUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'CineFlow-StreamChecker/2.3',
          Range: 'bytes=0-1023',
        },
      });
    }

    const latencyMs = Date.now() - startedAt;
    const isOk = res.status >= 200 && res.status < 400;

    if (!isOk) {
      return {
        url: rawUrl,
        streamType,
        status: 'broken',
        httpStatus: res.status,
        latencyMs,
        checkedAt,
        reason: `Nguồn phát phản hồi mã lỗi HTTP ${res.status}.`,
      };
    }

    return {
      url: rawUrl,
      streamType,
      status: latencyMs > 2500 ? 'degraded' : 'healthy',
      httpStatus: res.status,
      latencyMs,
      checkedAt,
      ...(latencyMs > 2500 ? { reason: `Phản hồi chậm (${latencyMs}ms).` } : {}),
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      url: rawUrl,
      streamType,
      status: 'broken',
      httpStatus: null,
      latencyMs,
      checkedAt,
      reason: isAbort
        ? `Hết thời gian chờ sau ${timeoutMs}ms.`
        : 'Không thể kết nối tới máy chủ nguồn phát.',
    };
  } finally {
    clearTimeout(timer);
  }
}
