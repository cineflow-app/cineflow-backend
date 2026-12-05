# CineFlow Backend

[![API Health](https://img.shields.io/badge/API-Vercel_Serverless-10b981?style=flat-square&logo=vercel&logoColor=white)](https://cineflow-backend-smoky.vercel.app/api/health)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?style=flat-square&logo=fastify)](https://fastify.dev)
[![Prisma](https://img.shields.io/badge/Prisma-6-2d3748?style=flat-square&logo=prisma)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-00e599?style=flat-square&logo=postgresql&logoColor=0b1220)](https://neon.tech)

The REST API & Serverless backend for **CineFlow**, built with **Fastify 5**, **TypeScript**, **Zod**, and **Prisma ORM** on **Neon PostgreSQL**.

## ✨ Capabilities

- **OWASP-Grade Auth & Sessions (`/api/auth`):** Argon2id password hashing, short-lived JWT Access Tokens + HttpOnly Refresh Token Rotation with reuse detection, RBAC (`USER` / `ADMIN`), profile update, password change, and remote session management.
- **Movies & TV Series (`/api/movies`):** Full CRUD, multi-genre filtering, sorting, rating filters, and multi-season Episode management (`POST/DELETE /:id/episodes`).
- **Infinite Catalog & Smart Poster Engine (`/api/catalog`):**
  - Safe-searched Internet Archive Public Domain movie search, direct MP4 stream resolution, 6-row Netflix home feed, and Admin bulk-sync into PostgreSQL.
  - Optional TMDB discovery, search, cast, and official YouTube trailers.
  - 3-tier Edge-cached Smart Poster proxy (`Archive.org` → `Wikipedia REST API` → unique Starlight SVG).
- **Engagement (`/api/history`, `/api/watchlist`, `/api/reviews`):** Automatic resume-watching sync, personal watchlist, and 1–10★ community ratings & reviews with automatic score aggregation.
- **Performance:** In-memory **Stale-While-Revalidate (SWR)** + **Singleflight** request coalescing, plus CDN-friendly `Cache-Control` headers.
- **Deployment Ready:** Runs seamlessly on **Vercel Serverless Functions** (`api/index.ts` + `vercel.json`) as well as traditional Node.js / Docker hosts.

## ⚙️ Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | ✅ | PostgreSQL connection string (Neon / local Docker) |
| `JWT_ACCESS_SECRET` | ✅ | Secret key (≥ 32 chars) for signing access tokens |
| `JWT_REFRESH_SECRET` | ✅ | Secret key (≥ 32 chars) for signing refresh tokens |
| `CORS_ORIGIN` | ✅ | Allowed frontend origin(s), comma-separated |
| `NODE_ENV` | — | `development`, `test`, or `production` |
| `TMDB_API_KEY` | — | Optional free TMDB v3 API key or v4 Read Access Token |

## 🧪 Scripts

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run seed     # Seed initial genres, Open Movies, and Admin/Demo accounts
npm run dev      # Start dev server with watch mode
npm test         # Run Vitest unit & route test suite (29 tests)
npm run build    # Compile TypeScript to dist/
```
