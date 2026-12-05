import { describe, it, expect, beforeAll } from 'vitest';

// Set deterministic test env vars before importing security utils
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long-5678';

describe('Security utilities', () => {
  let security: typeof import('../src/utils/security.js');

  beforeAll(async () => {
    security = await import('../src/utils/security.js');
  });

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await security.hashPassword('StrongPass123');
    expect(hash).toContain('$argon2id$');
    expect(await security.verifyPassword(hash, 'StrongPass123')).toBe(true);
    expect(await security.verifyPassword(hash, 'WrongPass123')).toBe(false);
  });

  it('signs and verifies access tokens', () => {
    const token = security.signAccessToken({
      sub: 'user_1',
      email: 'user@example.com',
      role: 'USER',
    });
    const decoded = security.verifyAccessToken(token);
    expect(decoded).toEqual({
      sub: 'user_1',
      email: 'user@example.com',
      role: 'USER',
    });
    expect(security.verifyAccessToken('invalid.token.value')).toBeNull();
  });

  it('signs and verifies refresh tokens and hashes them deterministically', () => {
    const { token, expiresAt } = security.signRefreshToken('user_1');
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    const decoded = security.verifyRefreshToken(token);
    expect(decoded?.sub).toBe('user_1');
    expect(decoded?.jti).toBeTruthy();

    const h1 = security.hashToken(token);
    const h2 = security.hashToken(token);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(token);
  });
});
