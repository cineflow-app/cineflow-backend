import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  TMDB_API_KEY: z.string().trim().optional().default(''),
  YOUTUBE_API_KEY: z.string().trim().optional().default(''),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
  APP_URL: z.string().trim().optional().default('http://localhost:3000'),
  GOOGLE_CLIENT_ID: z.string().trim().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional().default(''),
  FACEBOOK_CLIENT_ID: z.string().trim().optional().default(''),
  FACEBOOK_CLIENT_SECRET: z.string().trim().optional().default(''),
  DISCORD_CLIENT_ID: z.string().trim().optional().default(''),
  DISCORD_CLIENT_SECRET: z.string().trim().optional().default(''),
  GITHUB_CLIENT_ID: z.string().trim().optional().default(''),
  GITHUB_CLIENT_SECRET: z.string().trim().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().trim().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().optional().default(''),
  RESEND_API_KEY: z.string().trim().optional().default(''),
  EMAIL_FROM: z.string().trim().optional().default('CineFlow <onboarding@resend.dev>'),
  SENTRY_DSN: z.string().trim().optional().default(''),
  CRON_SECRET: z.string().trim().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
