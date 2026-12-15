# Kiến trúc Hệ thống & Danh sách API (v2.1)

> Xem đầy đủ bản đặc tả thiết kế tại [specs/2026-12-15-cineflow-design.md](specs/2026-12-15-cineflow-design.md) và cây thư mục chi tiết tại [project-structure.md](project-structure.md).

## Kiến trúc tổng thể
- **Frontend (`cineflow-frontend` — Next.js 15 App Router):** Deploy trên Vercel, proxy mọi request `/api/*` sang Backend thông qua `next.config.ts` `rewrites` để giữ **Same-Origin** cho `HttpOnly` Cookie trên cả Chrome và Safari/iOS. Hỗ trợ PWA (`/manifest.webmanifest`, `/sw.js`), SSR SEO metadata và client cache.
- **Backend (`cineflow-backend` — Fastify 5 + TypeScript + Prisma 6):** Deploy trên Render / Vercel Serverless, kết nối **Neon PostgreSQL 16** (TLS `sslmode=require`), tích hợp **Hybrid Cache** (L1 SWR + Singleflight, L2 Upstash Redis REST tùy chọn) và tìm kiếm tiếng Việt không dấu (`movies.searchText`).

## Danh sách API Endpoints

### Health
- `GET /api/health` — Kiểm tra trạng thái server, phiên bản (`2.1.0`), `cacheBackend` (`memory` | `upstash-redis`) và kết nối PostgreSQL.

### Auth (`/api/auth`)
- `POST /api/auth/register` — Đăng ký tài khoản mới (Argon2id + Zod password policy).
- `POST /api/auth/login` — Đăng nhập, cấp `cf_access_token` (15m) + `cf_refresh_token` (7d) qua `HttpOnly` Cookie.
- `POST /api/auth/refresh` — Xoay vòng Refresh Token; tự thu hồi toàn bộ phiên nếu phát hiện token bị dùng lại.
- `POST /api/auth/logout` — Thu hồi Refresh Token hiện tại và xóa cookie.
- `GET /api/auth/me` — Lấy thông tin tài khoản hiện tại.

### Movies & Episodes (`/api/movies`)
- `GET /api/movies` — Danh sách phim phân trang, tìm kiếm tiếng Việt không dấu (`?q=`), lọc (`?genre=&year=&yearFrom=&yearTo=&minRating=&sort=&featured=`).
- `GET /api/movies/genres` — Danh sách thể loại phim (cached SWR).
- `GET /api/movies/:slug` — Chi tiết phim, danh sách `episodes`, `watchProgress`, `episodeProgress`, `lastWatchedEpisodeId`, `inWatchlist`.
- `POST /api/movies`, `PATCH /api/movies/:id`, `DELETE /api/movies/:id` *(Admin RBAC)* — Quản lý phim (tự động cập nhật `searchText` & invalidate cache).
- `POST /api/movies/:id/episodes`, `DELETE /api/movies/:id/episodes/:episodeId` *(Admin RBAC)* — Quản lý tập phim bộ.

### Watch History & Episode Progress (`/api/history` — Yêu cầu đăng nhập, chống IDOR)
- `GET /api/history` — Lịch sử xem của user hiện tại (`lastWatchedAt DESC`).
- `PUT /api/history/:movieId` — Lưu tiến độ phim lẻ.
- `PUT /api/history/episodes/:episodeId` — Lưu tiến độ từng tập vào `episode_progress` đồng thời cập nhật `watch_history` của phim cha.
- `DELETE /api/history/:movieId` & `DELETE /api/history` — Xóa 1 mục hoặc toàn bộ lịch sử.

### Watchlist, Reviews, Catalog & AI
- `GET/POST/DELETE /api/watchlist` *(Auth)* — Danh sách yêu thích.
- `GET/POST/DELETE /api/reviews/:movieId` — Đánh giá sao & bình luận cộng đồng.
- `GET /api/catalog/archive`, `GET /api/catalog/archive/:identifier`, `GET /api/catalog/youtube/*` — Kho phim Public Domain & Anime Vietsub / Full HD mở rộng.
- `POST /api/ai/chat` — Trợ lý chọn phim CineFlow AI dựa trên dữ liệu thật trong Neon DB.
