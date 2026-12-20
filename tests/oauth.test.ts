import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  buildFacebookAppSecretProof,
  buildProviderAuthUrl,
  exchangeOAuthProfile,
  isOAuthProvider,
  normalizeOAuthIntent,
  parseOAuthStateCookie,
  serializeOAuthStateCookie,
} from '../src/modules/auth/oauth.service.js';

process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';
process.env.CORS_ORIGIN = 'http://localhost:3000';

describe('Multi-Provider OAuth 2.0 (Google, Facebook, Discord, GitHub)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const appMod = await import('../src/app.js');
    app = await appMod.buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('validates supported providers and sanitizes OAuth intent against open redirect', () => {
    expect(isOAuthProvider('google')).toBe(true);
    expect(isOAuthProvider('facebook')).toBe(true);
    expect(isOAuthProvider('discord')).toBe(true);
    expect(isOAuthProvider('github')).toBe(true);
    expect(isOAuthProvider('unknown')).toBe(false);

    expect(normalizeOAuthIntent('register')).toBe('register');
    expect(normalizeOAuthIntent('login')).toBe('login');
    expect(normalizeOAuthIntent('https://evil.example/phish')).toBe('login');

    const raw = serializeOAuthStateCookie('abc123state', 'register');
    expect(parseOAuthStateCookie(raw)).toEqual({ state: 'abc123state', intent: 'register' });
    expect(parseOAuthStateCookie('legacy_state_only')).toEqual({
      state: 'legacy_state_only',
      intent: 'login',
    });
  });

  it('builds valid OAuth 2.0 authorization URLs for Google, Facebook, Discord, and GitHub', () => {
    const redirect = 'https://cineflow-frontend.vercel.app/api/auth/oauth/google/callback';
    const googleUrl = new URL(buildProviderAuthUrl('google', redirect, 'st1', 'gid'));
    expect(googleUrl.origin).toBe('https://accounts.google.com');
    expect(googleUrl.searchParams.get('client_id')).toBe('gid');
    expect(googleUrl.searchParams.get('state')).toBe('st1');

    const fbUrl = new URL(buildProviderAuthUrl('facebook', redirect, 'st2', 'fbid'));
    expect(fbUrl.origin).toBe('https://www.facebook.com');
    expect(fbUrl.searchParams.get('scope')).toContain('email');

    const discordUrl = new URL(buildProviderAuthUrl('discord', redirect, 'st3', 'dsid'));
    expect(discordUrl.origin).toBe('https://discord.com');
    expect(discordUrl.searchParams.get('scope')).toBe('identify email');

    const ghUrl = new URL(buildProviderAuthUrl('github', redirect, 'st4', 'ghid'));
    expect(ghUrl.origin).toBe('https://github.com');
    expect(ghUrl.searchParams.get('scope')).toContain('user:email');
  });

  it('computes HMAC-SHA256 Facebook appsecret_proof and exchanges Facebook & Discord profiles cleanly', async () => {
    const proof = buildFacebookAppSecretProof('token_abc', 'secret_xyz');
    expect(proof).toMatch(/^[a-f0-9]{64}$/);

    // Facebook phone-only account without email falls back safely to synthetic email + providerAccountId
    const fbFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'fb_tok' }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: '99887766', name: 'Nguyen Van A' }), { status: 200 }),
      );
    const fbProfile = await exchangeOAuthProfile(
      'facebook',
      'fb_code',
      'http://localhost:3000/api/auth/oauth/facebook/callback',
      fbFetch as unknown as typeof fetch,
    );
    expect(fbProfile.provider).toBe('facebook');
    expect(fbProfile.providerAccountId).toBe('99887766');
    expect(fbProfile.isSyntheticEmail).toBe(true);
    expect(fbProfile.email).toBe('fb_99887766@oauth.cineflow.local');

    // Discord verified profile
    const discordFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'ds_tok' }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '1234567890',
            username: 'stargazer',
            global_name: 'Star Gazer',
            email: 'Star@Discord.Example',
            verified: true,
          }),
          { status: 200 },
        ),
      );
    const dsProfile = await exchangeOAuthProfile(
      'discord',
      'ds_code',
      'http://localhost:3000/api/auth/oauth/discord/callback',
      discordFetch as unknown as typeof fetch,
    );
    expect(dsProfile).toEqual({
      provider: 'discord',
      providerAccountId: '1234567890',
      email: 'star@discord.example',
      name: 'Star Gazer',
    });

    // Discord unverified email must be rejected
    const unverifiedDiscordFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'ds_tok' }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: '555', username: 'unver', email: 'u@x.com', verified: false }),
          { status: 200 },
        ),
      );
    await expect(
      exchangeOAuthProfile(
        'discord',
        'ds_code',
        'http://localhost:3000/api/auth/oauth/discord/callback',
        unverifiedDiscordFetch as unknown as typeof fetch,
      ),
    ).rejects.toMatchObject({ code: 'oauth_no_email' });
  });

  it('exposes all 4 social providers on GET /api/auth/providers and guards /oauth/accounts with 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/providers' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(typeof body.google).toBe('boolean');
    expect(typeof body.facebook).toBe('boolean');
    expect(typeof body.discord).toBe('boolean');
    expect(typeof body.github).toBe('boolean');
    expect(typeof body.emailReset).toBe('boolean');
    expect(body.demo).toBe(true);

    const accountsRes = await app.inject({ method: 'GET', url: '/api/auth/oauth/accounts' });
    expect(accountsRes.statusCode).toBe(401);
  });

  it('returns 404 for unknown OAuth providers and preserves register/login intent on redirects', async () => {
    const unknown = await app.inject({ method: 'GET', url: '/api/auth/oauth/myspace' });
    expect(unknown.statusCode).toBe(404);

    const fbRegister = await app.inject({
      method: 'GET',
      url: '/api/auth/oauth/facebook?intent=register',
    });
    expect(fbRegister.statusCode).toBe(302);
    expect(fbRegister.headers.location).toBe(
      'http://localhost:3000/register?error=facebook_not_configured',
    );

    const openRedirectAttempt = await app.inject({
      method: 'GET',
      url: '/api/auth/oauth/discord?intent=https://evil.com',
    });
    expect(openRedirectAttempt.statusCode).toBe(302);
    expect(openRedirectAttempt.headers.location).toBe(
      'http://localhost:3000/login?error=discord_not_configured',
    );
  });

  it('rejects CSRF state mismatch and handles user access_denied across Facebook and Discord callbacks', async () => {
    const fbForged = await app.inject({
      method: 'GET',
      url: '/api/auth/oauth/facebook/callback?code=abc&state=forged_state',
      headers: { cookie: 'cf_oauth_state=real_state.register' },
    });
    expect(fbForged.statusCode).toBe(302);
    expect(fbForged.headers.location).toBe(
      'http://localhost:3000/register?error=oauth_state_invalid',
    );

    const discordDenied = await app.inject({
      method: 'GET',
      url: '/api/auth/oauth/discord/callback?error=access_denied',
      headers: { cookie: 'cf_oauth_state=real_state.register' },
    });
    expect(discordDenied.statusCode).toBe(302);
    expect(discordDenied.headers.location).toBe('http://localhost:3000/register?error=oauth_denied');
  });
});
