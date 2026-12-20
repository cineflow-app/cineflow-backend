import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export const OAUTH_PROVIDER_IDS = ['google', 'facebook', 'discord', 'github'] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDER_IDS)[number];
export type OAuthIntent = 'login' | 'register';

export interface OAuthUserProfile {
  provider: OAuthProviderId;
  providerAccountId: string;
  email: string;
  name: string;
  isSyntheticEmail?: boolean;
}

export class OAuthFlowError extends Error {
  code: string;

  constructor(code: string, message?: string) {
    super(message || code);
    this.code = code;
  }
}

export function isOAuthProvider(value: string): value is OAuthProviderId {
  return (OAUTH_PROVIDER_IDS as readonly string[]).includes(value);
}

export function normalizeOAuthIntent(raw: string | undefined): OAuthIntent {
  return raw === 'register' ? 'register' : 'login';
}

export function serializeOAuthStateCookie(state: string, intent: OAuthIntent): string {
  return `${state}.${intent}`;
}

export function parseOAuthStateCookie(
  raw: string | undefined,
): { state: string; intent: OAuthIntent } | null {
  if (!raw) return null;
  const dotIdx = raw.lastIndexOf('.');
  if (dotIdx <= 0) {
    return { state: raw, intent: 'login' };
  }
  const state = raw.slice(0, dotIdx);
  const intent = normalizeOAuthIntent(raw.slice(dotIdx + 1));
  if (!state) return null;
  return { state, intent };
}

export function isStateMatch(expected: string | undefined, actual: string | undefined): boolean {
  if (!expected || !actual) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildFacebookAppSecretProof(accessToken: string, appSecret: string): string {
  return crypto.createHmac('sha256', appSecret).update(accessToken).digest('hex');
}

function getProviderCredentials(provider: OAuthProviderId): {
  clientId: string;
  clientSecret: string;
} {
  switch (provider) {
    case 'google':
      return { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
    case 'facebook':
      return { clientId: env.FACEBOOK_CLIENT_ID, clientSecret: env.FACEBOOK_CLIENT_SECRET };
    case 'discord':
      return { clientId: env.DISCORD_CLIENT_ID, clientSecret: env.DISCORD_CLIENT_SECRET };
    case 'github':
      return { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET };
  }
}

export function isProviderConfigured(provider: OAuthProviderId): boolean {
  const { clientId, clientSecret } = getProviderCredentials(provider);
  return Boolean(clientId && clientSecret);
}

export function getProvidersStatus() {
  return {
    google: isProviderConfigured('google'),
    facebook: isProviderConfigured('facebook'),
    discord: isProviderConfigured('discord'),
    github: isProviderConfigured('github'),
    emailReset: Boolean(env.RESEND_API_KEY),
    demo: true,
  };
}

export function buildProviderAuthUrl(
  provider: OAuthProviderId,
  redirectUri: string,
  state: string,
  overrideClientId?: string,
): string {
  const clientId = overrideClientId ?? getProviderCredentials(provider).clientId;

  switch (provider) {
    case 'google': {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid email profile');
      url.searchParams.set('prompt', 'select_account');
      url.searchParams.set('state', state);
      return url.toString();
    }
    case 'facebook': {
      const url = new URL('https://www.facebook.com/v21.0/dialog/oauth');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'public_profile,email');
      url.searchParams.set('state', state);
      return url.toString();
    }
    case 'discord': {
      const url = new URL('https://discord.com/oauth2/authorize');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'identify email');
      url.searchParams.set('state', state);
      return url.toString();
    }
    case 'github': {
      const url = new URL('https://github.com/login/oauth/authorize');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('scope', 'read:user user:email');
      url.searchParams.set('state', state);
      return url.toString();
    }
  }
}

export async function exchangeOAuthProfile(
  provider: OAuthProviderId,
  code: string,
  redirectUri: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OAuthUserProfile> {
  const { clientId, clientSecret } = getProviderCredentials(provider);

  if (provider === 'google') {
    const tokenRes = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) throw new OAuthFlowError('oauth_failed');

    const profileRes = await fetchImpl('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    if (!profile.sub || !profile.email || profile.email_verified === false) {
      throw new OAuthFlowError('oauth_no_email');
    }

    const email = profile.email.toLowerCase();
    return {
      provider: 'google',
      providerAccountId: String(profile.sub),
      email,
      name: (profile.name || email.split('@')[0]).slice(0, 80),
    };
  }

  if (provider === 'facebook') {
    const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', clientId);
    tokenUrl.searchParams.set('client_secret', clientSecret);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', code);

    const tokenRes = await fetchImpl(tokenUrl.toString());
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) throw new OAuthFlowError('oauth_failed');

    const proof = buildFacebookAppSecretProof(tokenData.access_token, clientSecret);
    const meUrl = new URL('https://graph.facebook.com/v21.0/me');
    meUrl.searchParams.set('fields', 'id,name,email');
    meUrl.searchParams.set('access_token', tokenData.access_token);
    meUrl.searchParams.set('appsecret_proof', proof);

    const profileRes = await fetchImpl(meUrl.toString());
    const profile = (await profileRes.json()) as {
      id?: string;
      name?: string;
      email?: string;
    };
    if (!profile.id) throw new OAuthFlowError('oauth_failed');

    const hasEmail = Boolean(profile.email && profile.email.includes('@'));
    const email = hasEmail
      ? profile.email!.toLowerCase()
      : `fb_${profile.id}@oauth.cineflow.local`;
    return {
      provider: 'facebook',
      providerAccountId: String(profile.id),
      email,
      name: (profile.name || `Facebook User ${profile.id.slice(-4)}`).slice(0, 80),
      isSyntheticEmail: !hasEmail,
    };
  }

  if (provider === 'discord') {
    const tokenRes = await fetchImpl('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) throw new OAuthFlowError('oauth_failed');

    const profileRes = await fetchImpl('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      id?: string;
      username?: string;
      global_name?: string | null;
      email?: string | null;
      verified?: boolean;
    };
    if (!profile.id || !profile.email || profile.verified !== true) {
      throw new OAuthFlowError('oauth_no_email');
    }

    const email = profile.email.toLowerCase();
    return {
      provider: 'discord',
      providerAccountId: String(profile.id),
      email,
      name: (profile.global_name || profile.username || email.split('@')[0]).slice(0, 80),
    };
  }

  // GitHub
  const tokenRes = await fetchImpl('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new OAuthFlowError('oauth_failed');

  const headers = {
    Authorization: `Bearer ${tokenData.access_token}`,
    'User-Agent': 'CineFlow/2.6',
    Accept: 'application/json',
  };
  const [userRes, emailsRes] = await Promise.all([
    fetchImpl('https://api.github.com/user', { headers }),
    fetchImpl('https://api.github.com/user/emails', { headers }),
  ]);
  const ghUser = (await userRes.json()) as {
    id?: number | string;
    name?: string;
    login?: string;
    email?: string;
  };
  const ghEmails = (await emailsRes.json()) as Array<{
    email: string;
    primary?: boolean;
    verified?: boolean;
  }>;
  const primaryEmail = Array.isArray(ghEmails)
    ? ghEmails.find((e) => e.primary && e.verified)?.email ||
      ghEmails.find((e) => e.verified)?.email
    : null;
  const email = (primaryEmail || ghUser.email || '').toLowerCase();
  if (!ghUser.id || !email) {
    throw new OAuthFlowError('oauth_no_email');
  }

  return {
    provider: 'github',
    providerAccountId: String(ghUser.id),
    email,
    name: (ghUser.name || ghUser.login || email.split('@')[0]).slice(0, 80),
  };
}
