# CineFlow v2.1 — Bản Đặc tả Thiết kế Hoàn chỉnh (Design Spec)

**Ngày:** 2026-12-15  
**Thư mục dự án:** `D:\Projects\cineflow-app`  
**GitHub Organization:** `https://github.com/cineflow-app` (`cineflow-frontend` + `cineflow-backend`)  
**Production URL:** `https://cineflow-frontend.vercel.app`  
**Design System:** Obsidian Aurora Cinema (Dark Night `#04050A` / `#060712` + Indigo-Cyan `#818CF8` / `#22D3EE` + Gold `#FBBF24`, font `Be Vietnam Pro`)

---

## 1. Mục tiêu & Lý do (Intent & Why)

Xây dựng nền tảng **Web App & PWA Xem Phim Trực Tuyến Full-Stack ("CineFlow")** chạy thật trên Internet cho nhiều người dùng cùng lúc, có cơ sở dữ liệu PostgreSQL thật trên Cloud (Neon), trình phát video đa nguồn mượt mà (HLS `.m3u8`, MP4, YouTube Full HD, Internet Archive Public Domain), tìm kiếm tiếng Việt không dấu siêu nhanh, đồng bộ lịch sử & tiến độ xem từng tập xuyên thiết bị, AI tư vấn phim dựa trên dữ liệu thật và hệ thống bảo mật chuẩn OWASP.

Mọi bộ phim hiển thị trên Trang chủ & Khám phá đều tuân thủ nguyên tắc **100% xem được ngay (Playable-First)** — không nhúng nguồn phim lậu vi phạm bản quyền, không để thẻ phim chết/chỉ có trailer gây hụt hẫng, không lộ bí mật `.env`.

---

## 2. Phạm vi: Goals, Non-Goals & Anti-Goals

### Goals
1. **Kho Phim 100% Xem Được Ngay (127+ phim trong Neon DB + 30.000+ phim Public Domain):**
   - Hỗ trợ đồng thời **Phim lẻ** & **Phim bộ theo Mùa/Tập (`Episode`)** với nút tự động chuyển tập tiếp theo kiểu Netflix (*Auto Next Episode Countdown*).
   - **Anime Vietsub Hub** & **Phim Việt Nam / Quốc tế Full HD** phát mượt trên Desktop & Mobile.
2. **Trình Phát Video Đa Nguồn & Pro Cinema Controls (`VideoPlayer`):**
   - Phát HLS (`.m3u8` qua `hls.js`), MP4 trực tiếp, Internet Archive và YouTube Full HD.
   - Đầy đủ điều khiển chuyên sâu: chọn độ phân giải, tốc độ phát (`0.5x–2x`), nạp phụ đề `.srt`/`.vtt`, chế độ rạp hát (*Theater Mode*), bộ lọc màu (*Standard / Vivid / Night*), hẹn giờ ngủ (*Sleep Timer*), đánh dấu cảnh (*Bookmarks*), phím tắt (`Space`, `←`/`→`, `F`), tự phục hồi lỗi mạng HLS.
3. **Đồng bộ Lịch sử & Tiến độ Xem Xuyên Thiết bị (PostgreSQL):**
   - Lưu tiến độ từng giây cho phim lẻ (`watch_history`) và **từng tập phim (`episode_progress`)** trên Neon PostgreSQL, tự động cập nhật phim cha vào hàng *"Tiếp tục xem"*, hiện thanh tiến độ & huy hiệu *"Đã xem"* trên từng tập và nút *"Xem tiếp Tập X (mm:ss)"*.
4. **Tìm kiếm Tiếng Việt Không Dấu Siêu Nhanh (`Ctrl+K` & Inline Search):**
   - Chuẩn hóa bỏ dấu (`đ → d`, strip NFD diacritics) lưu tại cột indexed `movies.searchText` (đã backfill 127/127 phim).
   - Tìm kiếm tiến bộ (*Progressive Search*): hiển thị kết quả từ Neon DB tức thì (`~200ms`) mà không bị chặn bởi API Internet Archive bên ngoài.
5. **CineFlow AI Chat Box (`/api/ai/chat` + `AiChatWidget`):**
   - Trợ lý chọn phim dựa 100% trên dữ liệu thật trong Neon PostgreSQL (trả về thẻ phim bấm xem ngay), hoạt động không cần API key và tự nâng cấp khi có `GEMINI_API_KEY`.
6. **Cộng đồng, Quản trị & Tài khoản Bảo mật OWASP:**
   - Đăng ký/Đăng nhập (`Argon2id` + Access JWT 15 phút + Refresh Token Rotation trong `HttpOnly` Cookie + phát hiện tái sử dụng token), 1-click Demo Login, trang `/account` quản lý phiên, Đánh giá/Bình luận (`Review`), Danh sách yêu thích (`Watchlist`), và trang `/admin` kèm **Admin Analytics Dashboard**.
7. **PWA & Kiểm thử Tự động 3 Lớp (64/64 Tests Pass):**
   - Web App Manifest (`/manifest.webmanifest`), Service Worker (`/sw.js`), Apple Web App meta.
   - 36 bài test Backend (`Vitest`), 17 bài unit test Frontend (`Vitest`), 11 kịch bản Playwright E2E thật trên Chromium (Desktop & Mobile `390×844`), GitHub Actions CI xanh ở cả 2 repo.

### Non-Goals (Đợt 1)
- Watch Party xem chung thời gian thực qua WebSockets (thuộc Đợt 3).
- Tự host/transcode file video `.mp4` gốc trên Backend server (luôn phát qua CDN/HLS/YouTube/Archive).
- Cào phim lậu hoặc vượt tường bản quyền.

### Anti-Goals (Coi như thất bại dù code chạy)
- Ảnh poster/backdrop bị vỡ (bắt buộc qua `SmartImage` có shimmer + fallback SVG cục bộ).
- Màn hình trống trơn khi đang tải (bắt buộc có `Skeletons` & `loading.tsx`).
- Bấm vào phim ở dưới trang mà trang chi tiết bị nhảy xuống cuối trang (cấm `html { scroll-behavior: smooth }`, bắt buộc có `ScrollToTop` reset tức thì).
- Lớp overlay hover trên `MovieCard` chặn mất thao tác click vào poster phim.
- Lưu JWT trong `localStorage`, commit file `.env`, hoặc tin `userId` từ client (IDOR).

---

## 3. Phương án Kiến trúc Đã Chọn

- **Tổ chức GitHub Organization 2 Repo Độc Lập (`cineflow-app`):**
  - `cineflow-frontend`: Next.js 15 (App Router, React 19, TypeScript strict, Tailwind CSS v4) deploy trên **Vercel**, proxy toàn bộ `/api/*` sang Backend qua `next.config.ts` `rewrites` để giữ **Same-Origin Cookie** ổn định trên mọi trình duyệt kể cả Safari/iOS.
  - `cineflow-backend`: Fastify 5 + TypeScript + Zod + Prisma ORM v6 deploy trên **Render / Vercel Serverless**, kết nối **Neon PostgreSQL 16** (TLS `sslmode=require`).
- **Tầng Cache Lai 2 Lớp (`src/utils/cache.ts`):**
  - **L1:** Stale-While-Revalidate + Singleflight request coalescing trong RAM (`< 1ms`).
  - **L2 (tùy chọn):** Upstash Redis REST API (bật tức thì khi có `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, tự fallback êm sang L1 nếu chưa cấu hình).

---

## 4. Ràng buộc Kỹ thuật & Bảo mật Bắt buộc (OWASP)

1. **Runtime:** Node `v22 LTS`, TypeScript `strict: true`, Next.js `15.5.x`, React `19`, Fastify `5`, Prisma `6` (`binaryTargets = ["native", "rhel-openssl-3.0.x"]`), Zod `3`, Argon2, Vitest `3`, Playwright.
2. **Xác thực & Phiên:**
   - Băm mật khẩu bằng **Argon2id** (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
   - `cf_access_token` (HS256, 15 phút) + `cf_refresh_token` (7 ngày, lưu SHA-256 hash trong DB, xoay vòng mỗi lần refresh; nếu phát hiện tái sử dụng token đã thu hồi → thu hồi toàn bộ phiên của user).
   - Chống IDOR: mọi API `/history`, `/watchlist`, `/reviews` luôn lấy `userId` từ JWT đã xác thực ở server.
   - Phân quyền RBAC: `requireAdmin` bảo vệ mọi API `POST/PATCH/DELETE` kho phim & tập phim (`403 Forbidden` với `USER`).
3. **Bảo vệ HTTP & Payload:**
   - Helmet security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, HSTS), CORS whitelist nghiêm ngặt (`cb(null, false)` thay vì ném lỗi `500`), Rate Limit toàn cục `120 req/phút` + Auth `10 req/phút`, giới hạn body JSON `1MB`.
   - Validate 100% `body`/`query`/`params` bằng Zod; chặn URL độc hại `javascript:`, `data:`, `ftp:`.
4. **Quy ước Git:**
   - Tách commit riêng theo từng repo (`cineflow-frontend` / `cineflow-backend`), tuân thủ **Conventional Commits** (`feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`, `security`) kèm tiêu đề ngắn gọn và nội dung gạch đầu dòng chi tiết.

---

## 5. Mô hình Dữ liệu (Neon PostgreSQL — 9 Bảng Prisma)

- **`users`**: `id`, `email @unique`, `name`, `passwordHash`, `role (USER|ADMIN)`, `createdAt`, `updatedAt`.
- **`refresh_tokens`**: `id`, `userId`, `tokenHash @unique`, `expiresAt`, `revokedAt?`, `userAgent?`, `ipAddress?`, `createdAt`.
- **`movies`**: `id`, `slug @unique`, `title`, `description`, `searchText` *(indexed, không dấu)*, `releaseYear`, `durationSeconds`, `posterUrl`, `backdropUrl`, `streamUrl`, `trailerUrl?`, `rating`, `featured`, `isSeries`, `isPublished`, `createdAt`, `updatedAt`.
- **`episodes`**: `id`, `movieId`, `seasonNumber`, `episodeNumber`, `title`, `description?`, `durationSeconds`, `streamUrl`, `thumbnailUrl?` — `@@unique([movieId, seasonNumber, episodeNumber])`.
- **`episode_progress`**: `id`, `userId`, `movieId`, `episodeId`, `progressSeconds`, `durationSeconds`, `completed`, `lastWatchedAt` — `@@unique([userId, episodeId])`.
- **`watch_history`**: `id`, `userId`, `movieId`, `progressSeconds`, `durationSeconds`, `completed`, `lastWatchedAt` — `@@unique([userId, movieId])`.
- **`watchlist`**: `id`, `userId`, `movieId`, `createdAt` — `@@unique([userId, movieId])`.
- **`reviews`**: `id`, `userId`, `movieId`, `rating`, `comment`, `createdAt`, `updatedAt` — `@@unique([userId, movieId])`.
- **`genres` & `movie_genres`**: Danh mục thể loại & bảng nối N-N.

---

## 6. Danh sách API Routes Hoàn chỉnh

- **Health:** `GET /api/health` *(trả `status`, `version: 2.1.0`, `runtime`, `cacheBackend`, `database`)*.
- **Auth (`/api/auth`):** `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`.
- **Movies & Episodes (`/api/movies`):**
  - `GET /` (`?q=&genre=&year=&yearFrom=&yearTo=&minRating=&sort=&featured=&page=&limit=` — hỗ trợ tìm tiếng Việt không dấu)
  - `GET /genres`
  - `GET /:slug` *(trả `movie`, `episodes`, `watchProgress`, `episodeProgress`, `lastWatchedEpisodeId`, `inWatchlist`)*
  - `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/episodes`, `DELETE /:id/episodes/:episodeId` *(Admin RBAC)*
- **History (`/api/history` — Auth):**
  - `GET /`, `PUT /:movieId`, `PUT /episodes/:episodeId` *(sync tập + phim cha)*, `DELETE /:movieId`, `DELETE /`.
- **Watchlist (`/api/watchlist` — Auth):** `GET /`, `POST /:movieId`, `DELETE /:movieId`.
- **Reviews (`/api/reviews`):** `GET /:movieId`, `POST /:movieId` *(Auth)*, `DELETE /:movieId` *(Auth)*.
- **External Catalog (`/api/catalog`):** `GET /archive`, `GET /archive/:identifier`, `GET /youtube/anime`, `GET /youtube/movies`.
- **AI Chat (`/api/ai`):** `POST /chat` *(grounded Neon DB recommendations + optional Gemini)*.

---

## 7. Ma trận Kiểm thử & Nghiệm thu (64/64 PASS)

- **Backend (`36/36` — 7 file `Vitest`):** `security.test.ts`, `validation.test.ts`, `text.test.ts`, `cache.test.ts`, `catalog.test.ts`, `ai.test.ts`, `routes.test.ts`.
- **Frontend Unit (`17/17` — 4 file `Vitest`):** `api.test.ts`, `cache.test.ts`, `youtube.test.ts`, `admin-analytics.test.ts`.
- **Playwright E2E trên Production (`11/11` — Chromium Desktop & Mobile `390×844`):**
  Trang chủ (headers/0 JS error/0 5xx/0 ảnh vỡ), Scroll-to-top (Home → Detail → Related → Watch), Tìm kiếm `Ctrl+K`, Tìm kiếm tiếng Việt không dấu (`chuyen sinh`), PWA Manifest + SW + Health v2.1, AI Chat, Luồng Auth đầy đủ (Demo Login → History → Watchlist → Account → Logout), Đăng ký password meter, Khám phá Anime Vietsub HD, Xem phim Full HD, Mobile không tràn ngang.
