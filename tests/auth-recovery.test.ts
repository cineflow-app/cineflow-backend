import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { forgotPasswordSchema, resetPasswordSchema } from '../src/modules/auth/auth.schema.js';
import { buildResetPasswordHtml, sendPasswordResetEmail } from '../src/utils/email.js';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Password Recovery, Resend Email Service & OAuth State Security', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const appMod = await import('../src/app.js');
    app = await appMod.buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('validates forgotPassword and resetPassword schemas strictly', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: 'User@CineFlow.App' }).success).toBe(true);

    expect(
      resetPasswordSchema.safeParse({ token: 'short', newPassword: 'StrongPassword1' }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        token: 'a'.repeat(64),
        newPassword: 'weakpassword',
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        token: 'a'.repeat(64),
        newPassword: 'CineFlowNew2026',
      }).success,
    ).toBe(true);
  });

  it('escapes HTML in reset password email template and handles Resend API cleanly', async () => {
    const html = buildResetPasswordHtml({
      userName: '<script>alert(1)</script>',
      resetUrl: 'https://cineflow-frontend.vercel.app/reset-password?token=abc',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');

    const disabledRes = await sendPasswordResetEmail(
      {
        to: 'user@example.com',
        userName: 'Tester',
        resetUrl: 'https://cineflow-frontend.vercel.app/reset-password?token=abc',
      },
      fetch,
      '',
    );
    expect(disabledRes.delivered).toBe(false);
    expect(disabledRes.provider).toBe('disabled');

    const mockFetch = vi.fn().mockResolvedValueOnce(new Response('{"id":"em_123"}', { status: 200 }));
    const okRes = await sendPasswordResetEmail(
      {
        to: 'user@example.com',
        userName: 'Tester',
        resetUrl: 'https://cineflow-frontend.vercel.app/reset-password?token=abc',
      },
      mockFetch as unknown as typeof fetch,
      're_test_key_123',
    );
    expect(okRes.delivered).toBe(true);
    expect(okRes.provider).toBe('resend');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('exposes google, github, demo and emailReset flags on GET /api/auth/providers', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/providers' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(typeof body.google).toBe('boolean');
    expect(typeof body.github).toBe('boolean');
    expect(typeof body.emailReset).toBe('boolean');
    expect(body.demo).toBe(true);
  });

  it('rejects malformed forgot-password / reset-password payloads with 400', async () => {
    const badForgot = await app.inject({
      method: 'POST',
      url: '/api/auth/forgot-password',
      payload: { email: 'invalid-email' },
    });
    expect(badForgot.statusCode).toBe(400);
    expect(badForgot.json().error).toBe('ValidationError');

    const badReset = await app.inject({
      method: 'POST',
      url: '/api/auth/reset-password',
      payload: { token: '123', newPassword: 'weak' },
    });
    expect(badReset.statusCode).toBe(400);
    expect(badReset.json().error).toBe('ValidationError');
  });

  it('protects OAuth callbacks against CSRF state mismatch', async () => {
    const googleCallback = await app.inject({
      method: 'GET',
      url: '/api/auth/oauth/google/callback?code=abc&state=forged_state',
      headers: { cookie: 'cf_oauth_state=real_state_123' },
    });
    expect(googleCallback.statusCode).toBe(302);
    expect(googleCallback.headers.location).toContain('error=oauth_state_invalid');

    const githubCallback = await app.inject({
      method: 'GET',
      url: '/api/auth/oauth/github/callback?code=abc&state=forged_state',
      headers: { cookie: 'cf_oauth_state=real_state_123' },
    });
    expect(githubCallback.statusCode).toBe(302);
    expect(githubCallback.headers.location).toContain('error=oauth_state_invalid');
  });
});
