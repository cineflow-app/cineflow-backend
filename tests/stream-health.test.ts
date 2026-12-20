import { describe, expect, it, vi } from 'vitest';
import {
  checkStreamHealth,
  detectStreamType,
  isSafePublicStreamUrl,
} from '../src/utils/stream-health.js';

describe('Stream Health Checker & OWASP SSRF Protection', () => {
  it('blocks localhost, private IPv4/IPv6, metadata IPs, and non-http schemes', () => {
    const unsafeUrls = [
      'http://localhost:4000/secret',
      'http://127.0.0.1/admin',
      'http://10.0.0.5/video.mp4',
      'http://192.168.1.10/stream.m3u8',
      'http://172.16.0.1/stream.m3u8',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]:8080/test',
      'http://service.internal/stream.m3u8',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'not-a-valid-url',
    ];

    for (const url of unsafeUrls) {
      expect(isSafePublicStreamUrl(url), `Should block ${url}`).toBe(false);
    }
  });

  it('allows valid public streaming URLs and detects stream types accurately', () => {
    expect(isSafePublicStreamUrl('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8')).toBe(true);
    expect(isSafePublicStreamUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(true);
    expect(isSafePublicStreamUrl('https://archive.org/download/sample/movie.mp4')).toBe(true);

    expect(detectStreamType('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8')).toBe('hls');
    expect(detectStreamType('https://archive.org/download/sample/movie.mp4')).toBe('mp4');
    expect(detectStreamType('https://youtu.be/dQw4w9WgXcQ')).toBe('youtube');
    expect(detectStreamType('https://example.com/stream')).toBe('other');
  });

  it('returns blocked immediately for unsafe URLs without calling fetch', async () => {
    const mockFetch = vi.fn();
    const res = await checkStreamHealth(
      'http://169.254.169.254/latest/meta-data/',
      3000,
      mockFetch as unknown as typeof fetch,
    );

    expect(res.status).toBe('blocked');
    expect(res.httpStatus).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('falls back to Range GET when HEAD returns 405 Method Not Allowed', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response('ok', { status: 206 }));

    const res = await checkStreamHealth(
      'https://cdn.example.com/movie.m3u8',
      3000,
      mockFetch as unknown as typeof fetch,
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(res.status).toBe('healthy');
    expect(res.httpStatus).toBe(206);
    expect(res.streamType).toBe('hls');
  });

  it('marks 404 or network errors as broken', async () => {
    const mock404 = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }));
    const res404 = await checkStreamHealth(
      'https://cdn.example.com/missing.mp4',
      3000,
      mock404 as unknown as typeof fetch,
    );
    expect(res404.status).toBe('broken');
    expect(res404.httpStatus).toBe(404);

    const mockErr = vi.fn().mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const resErr = await checkStreamHealth(
      'https://cdn.example.com/down.mp4',
      3000,
      mockErr as unknown as typeof fetch,
    );
    expect(resErr.status).toBe('broken');
    expect(resErr.httpStatus).toBeNull();
  });
});
