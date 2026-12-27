# CineFlow — Bộ nhớ Dự án & Nhật ký Ngữ cảnh (PROJECT MEMORY)

> **Quy tắc vận hành file này (Living Document):**
> File này là **nguồn sự thật duy nhất (Single Source of Truth)** lưu toàn bộ ngữ cảnh, kiến trúc, quy ước bắt buộc, lịch sử phát triển, bài học sửa lỗi và lộ trình của dự án **CineFlow**.
> Mỗi khi có **quyết định mới, tính năng mới, lỗi quan trọng đã sửa, thay đổi hạ tầng hoặc lưu ý cần ghi nhớ**, AI và lập trình viên phải **cập nhật / ghi bổ sung vào cuối mục 9 (Nhật ký Cập nhật)** và đồng bộ bản sao tại `backend/docs/project-memory.md`.
> **TUYỆT ĐỐI KHÔNG** ghi mật khẩu Database thật (`DATABASE_URL`), `JWT_SECRET`, API keys hay token bí mật vào file này.

- **Phiên bản hiện tại:** `v3.0.0` (Production Live & Verified)
- **Cập nhật lần cuối:** `2026-12-27`
- **Thư mục gốc trên máy:** `D:\Projects\cineflow-app\`

---

## 1. Tổng quan Dự án & Production URLs

**CineFlow** là ứng dụng web xem phim & Anime Vietsub Full-Stack + PWA theo chủ đề **Obsidian Aurora Cinema** (bầu trời đêm, ánh cực quang xanh lam–tím dịu mắt), tối ưu tốc độ tải, bảo mật theo chuẩn OWASP và chạy thực tế trên Cloud.

| Thành phần | URL / Vị trí | Hạ tầng | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Frontend (Live)** | `https://cineflow-frontend.vercel.app` | Vercel | Proxy `/api/*` → `BACKEND_INTERNAL_URL` qua `next.config.ts` để giữ `HttpOnly` cookie same-origin |
| **Backend API (Live)** | `https://cineflow-backend-smoky.vercel.app` | Vercel Serverless | `CORS_ORIGIN=https://cineflow-frontend.vercel.app`, health check tại `/api/health` (fallback Render: `cineflow-backend-h1io.onrender.com`) |
| **Database (Live)** | Neon PostgreSQL 16 (`us-east-2`) | Neon Cloud | Connection string lưu trong `backend/.env` (gitignored); dùng **Direct URL** khi chạy `prisma db push` / `migrate` |
| **GitHub Org** | `https://github.com/cineflow-app` | GitHub | Tổ chức chứa 2 repo độc lập |
| **Repo Frontend** | `https://github.com/cineflow-app/cineflow-frontend` | `D:\Projects\cineflow-app\frontend` | Next.js 15 App Router + Playwright E2E |
| **Repo Backend** | `https://github.com/cineflow-app/cineflow-backend` | `D:\Projects\cineflow-app\backend` | Fastify 5 + Prisma 6 + Docs |

### Tài khoản Demo có sẵn trên Neon DB
- **Admin:** `admin@cineflow.local` / `Admin@123456`
- **User Demo:** `demo@cineflow.local` / `Demo@123456` (hỗ trợ nút **Đăng nhập Demo 1 chạm** trên trang `/login`)

---

## 2. Quy tắc Bắt buộc (User Standing Rules)

1. **Tách riêng 2 Repo con trên GitHub Organization `cineflow-app`:**
   - Mọi thay đổi ở Frontend commit & push riêng ở `D:\Projects\cineflow-app\frontend`.
   - Mọi thay đổi ở Backend (và tài liệu hệ thống trong `backend/docs/`) commit & push riêng ở `D:\Projects\cineflow-app\backend`.
2. **Quy chuẩn Commit (Conventional Commits — Bắt buộc):**
   - Mỗi commit phải có **prefix rõ ràng**: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`, `security`.
   - Phải có **tiêu đề ngắn gọn, rõ phạm vi** (ví dụ: `feat(playlists): add custom playlists CRUD and modal`) **KÈM nội dung chi tiết dạng gạch đầu dòng** giải thích đã thay đổi gì và vì sao.
3. **Quy trình Nghiệm thu Khép kín (Test → Fix → Verify Loop):**
   - Mỗi khi thêm tính năng hoặc sửa lỗi: viết/cập nhật test tương ứng → chạy `tsc --noEmit` + Unit/Integration tests (Vitest) + `next build` → chạy **Playwright E2E** kiểm thử như người dùng thật → sửa triệt để mọi lỗi phát sinh → lặp lại đến khi **0 lỗi, 0 retry**.
4. **Cập nhật Bộ nhớ Dự án:**
   - Mọi thông tin cần ghi nhớ, quyết định kỹ thuật hoặc tổng hợp mới đều ghi bổ sung vào `PROJECT_MEMORY.md` (và đồng bộ `backend/docs/project-memory.md`).
5. **Bản quyền & An toàn nguồn phát:**
   - Chỉ sử dụng nguồn phim Public Domain / Creative Commons / nguồn hợp pháp đã kiểm chứng HTTP 200 (HLS `.m3u8`, MP4, YouTube, Internet Archive). Không nhúng nguồn lậu, không lưu video vào Database.
6. **Ghi chú Môi trường Windows:**
   - Công cụ trên máy: Node `v22.16.0`, npm `10.9.2`, Git `2.49.0`, Docker `29.1.3` (không cài `gh` CLI và `vercel` CLI).

---

## 3. Kiến trúc Hệ thống & Công nghệ (v2.2.0)

### Frontend (`cineflow-frontend`)
- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4.
- **Typography & UI:** Font `Be Vietnam Pro` hỗ trợ tiếng Việt đầy đủ; thiết kế **Obsidian Aurora Cinema**; `SmartImage` có shimmer skeleton + ảnh SVG dự phòng (0% ảnh vỡ); không bao giờ để màn hình trống khi đang tải.
- **Streaming Player:** `VideoPlayer.tsx` hỗ trợ HLS (`hls.js`), MP4, YouTube Embed, Internet Archive; có **Auto Next Episode**, lưu & đồng bộ tiến độ xem từng tập đa thiết bị.
- **PWA:** `manifest.ts`, Service Worker `public/sw.js` (`v2` — chỉ fallback `/offline.html` khi `request.mode === 'navigate'`, bỏ qua `/api/*`), `PwaRegistrar.tsx`, Apple Web App meta.
- **Tính năng chính (14 routes):**
  - `/` (Trang chủ: Hero, **Top 10 Trending**, Continue Watching, Danh mục phim)
  - `/explore` (Khám phá & lọc thể loại, sắp xếp)
  - `/movies/[slug]` (Chi tiết phim, danh sách tập, tiến độ từng tập, nút lưu Playlist, Đánh giá & Bình luận)
  - `/watch/[slug]` (Trình phát phim, chuyển tập, tự động ghi nhận lượt xem & đồng bộ tiến độ)
  - `/playlists` & `/playlists/[slug]` (Danh sách phát cá nhân & công khai, tạo/sửa/xóa, thêm/gỡ phim)
  - `/watchlist`, `/history`, `/account` (Quản lý phiên đăng nhập), `/login`, `/register`, `/admin` (Analytics & Quản lý kho phim)
  - Tiện ích toàn cục: `CommandSearch` (`Ctrl+K`, tìm kiếm tiếng Việt không dấu + progressive fetch), `CineFlow AI Chat Box`, `ScrollToTop`.

### Backend (`cineflow-backend`)
- **Framework:** Fastify 5 + TypeScript + Zod validation.
- **ORM & DB:** Prisma 6 (`binaryTargets = ["native", "rhel-openssl-3.0.x"]`) + Neon PostgreSQL 16.
- **Caching:** Hybrid 2 tầng (`src/utils/cache.ts`) — **L1 in-memory SWR singleflight** + **L2 Upstash Redis REST** (tự động kích hoạt khi có `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, fallback an toàn sang memory nếu không cấu hình). `GET /api/health` trả về `cacheBackend`.
- **Tìm kiếm Tiếng Việt không dấu:** `src/utils/text.ts` (`normalizeVietnamese`, `buildMovieSearchText`) kết hợp cột index `Movie.searchText` (đã backfill 127/127 phim).
- **Bảo mật:**
  - `HttpOnly`, `Secure`, `SameSite` cookies cho Access Token & Refresh Token Rotation (lưu hash token trong bảng `refresh_tokens`, cho phép thu hồi từng phiên hoặc tất cả phiên).
  - Password hashing chuẩn mạnh (`bcryptjs` / scrypt), RBAC (`USER` / `ADMIN`), chống IDOR chặt chẽ ở mọi endpoint sở hữu tài nguyên (Playlists, Reviews, History, Sessions).
  - `@fastify/helmet`, `@fastify/cors` (whitelist origin chuẩn, trả `cb(null, false)` thay vì HTTP 500), `@fastify/rate-limit` (rate-limit riêng cho auth và `POST /api/movies/:id/view`).

### Cơ sở Dữ liệu (11+ Prisma Models)
- `User` (`users`), `RefreshToken` (`refresh_tokens`)
- `Movie` (`movies` — gồm `searchText` indexed & `viewCount`), `Episode` (`episodes`)
- `Genre` (`genres`), `MovieGenre` (`movie_genres`)
- `WatchHistory` (`watch_history`), `EpisodeProgress` (`episode_progress`)
- `Watchlist` (`watchlist`), `Review` (`reviews`)
- `Playlist` (`playlists`), `PlaylistItem` (`playlist_items`)

---

## 4. Trạng thái Kiểm thử Đã Nghiệm thu (112/112 PASS)

| Bộ kiểm thử | Lệnh chạy | Kết quả gần nhất |
| :--- | :--- | :--- |
| **Backend Unit & API Security** | `cd backend && npm run typecheck && npx vitest run` | **70/70 PASS** (15 files) |
| **Frontend Unit & Build** | `cd frontend && npm run typecheck && npx vitest run && npm run build` | **20/20 PASS** (5 files) + **17/17 routes** build sạch |
| **Playwright E2E (Live Prod — 12 bộ theo từng tính năng & nút bấm)** | `cd frontend && npm run test:e2e` | **22/22 PASS** (12 files `01`..`12`) trên `https://cineflow-frontend.vercel.app` |

---

## 5. Tài liệu Kiến trúc & Thiết kế Đã Có

- Bản Đặc tả Thiết kế: `backend/docs/specs/2026-12-15-cineflow-design.md`
- Kế hoạch Lộ trình Phase 1–3: `backend/docs/plans/2026-12-15-cineflow-roadmap-plan.md`
- Cây thư mục & File hoàn chỉnh: `backend/docs/project-structure.md`
- Kiến trúc, Triển khai & Git Workflow: `backend/docs/architecture.md`, `backend/docs/deployment.md`, `backend/docs/git-workflow.md`
- Design System & README: `frontend/DESIGN.md`, `frontend/README.md`, `backend/README.md`

---

## 6. Lịch sử Các Giai đoạn Đã Hoàn thành (Changelog)

- **v1.0.0 — MVP & Deploy Cloud:** Xây dựng full-stack Next.js 15 + Fastify 5 + Neon PostgreSQL, giao diện trời đêm, Auth HttpOnly cookie, lịch sử xem, watchlist, tách 2 repo vào GitHub Org `cineflow-app`, deploy lên Vercel + Render.
- **v2.0.0 — Nâng cấp Nội dung & Tính năng:** Nạp 127+ phim & Anime Vietsub, hỗ trợ Episodes/Seasons + Auto Next Episode, Đánh giá & Bình luận, CineFlow AI Chat Box, Admin Analytics Dashboard, quản lý phiên đăng nhập, Command Search (`Ctrl+K`), Demo 1-click Login.
- **v2.0.1 — Fix UX Scroll & Search (`cb07d2c`, `590bbb4`):**
  - Sửa lỗi trang chi tiết phim nhảy xuống cuối trang khi mở phim.
  - Sửa lỗi overlay hover của `MovieCard` chặn click vào poster.
  - Tối ưu `CommandSearch` chạy progressive (kết quả Neon DB hiện ngay không bị chặn bởi Internet Archive API).
- **v2.1.0 — Đợt 1 (Foundation & Performance — `2b1a4f2`, `7cdf282`, `14e67b8`):**
  - Tìm kiếm tiếng Việt không dấu (`Movie.searchText` + backfill 127/127 phim).
  - Đồng bộ tiến độ xem từng tập đa thiết bị (`EpisodeProgress` + `PUT /api/history/episodes/:episodeId`).
  - Nâng cấp Cache 2 tầng (L1 SWR + L2 Upstash Redis REST tùy chọn).
  - Hoàn thiện PWA (`manifest.ts`, `sw.js` v2, `offline.html`, `PwaRegistrar`).
- **v2.2.0 — Đợt 2 Phần 1 (Trending & Custom Playlists — `68bcb05`, `d054d49`):**
  - **Top 10 Trending:** `Movie.viewCount`, `GET /api/movies/trending?limit=10` (tính từ `watch_history` 7 ngày + `viewCount` + `rating`), `POST /api/movies/:id/view` có rate-limit.
  - **Custom Playlists:** Schema `Playlist` & `PlaylistItem`, full CRUD API chống IDOR + quyền riêng tư `403`, trang `/playlists`, `/playlists/[slug]`, `SaveToPlaylistModal`, menu Navbar Desktop & Mobile.
- **v2.3.0 — Đợt 2 Phần 2 (Review Pagination, Admin Moderation & Stream Health Checker):**
  - **Phân trang & Sắp xếp Bình luận:** `GET /api/reviews/:movieId?page=&limit=&sort=newest|highest|lowest` trả về `totalPages`, `hasMore`, `myReview`, chỉ tính rating từ bình luận không bị ẩn; UI `MovieReviews.tsx` hỗ trợ sắp xếp & nút "Xem thêm bình luận".
  - **Kiểm duyệt Bình luận Admin:** Thêm cột `isHidden`, `moderationNote`, `moderatedAt` vào `Review` (đã push Neon DB), API `GET /api/reviews/admin/list` & `PATCH /api/reviews/admin/:reviewId/moderate`, tab **Kiểm duyệt Bình luận** trong `/admin`.
  - **Sức khỏe Luồng phát (Stream Health Checker):** Utility `stream-health.ts` có lớp chống **OWASP SSRF** (chặn localhost, private IPv4/IPv6, metadata IP, non-http scheme), hỗ trợ YouTube oEmbed + fallback `Range GET` khi CDN chặn `HEAD`, API `POST /api/movies/:id/check-stream` & `POST /api/movies/admin/check-streams`, tab **Sức khỏe Luồng phát** trong `/admin`.
- **v2.4.0 — Đợt 3 Phần 1 (Watch Party — Xem chung Realtime Serverless-Safe):**
  - **Prisma Models:** Thêm `WatchPartyRoom` (`watch_party_rooms`) và `WatchPartyMessage` (`watch_party_messages`) lên Neon PostgreSQL, tương thích 100% với **Vercel Serverless** (không phụ thuộc WebSocket stateful).
  - **Backend API (`/api/watch-party`):** Tạo phòng mã ngắn `CF-XXXX`, danh sách phòng LIVE, polling tăng dần `?after=ISO`, công thức bù trễ thời gian phát (`computeEffectivePlaybackTime`), Host-only sync play/pause/seek/đổi tập (`403` chống IDOR nếu khách cố chiếm quyền), chat & biểu cảm có rate-limit.
  - **Frontend UI:** Sảnh `/party`, phòng xem chung `/party/[code]` với `PartyPlayer` (hỗ trợ HLS/MP4 + YouTube đồng bộ + tự dừng polling khi ẩn tab), Live Chat + Quick Reactions nổi (🔥 ❤️ 😂 😱 👏 ✨), nút **Xem chung** trên Navbar (Desktop & Mobile) và trang chi tiết phim.
- **v2.5.0 — Đợt 2 Phần 3 (Quên mật khẩu qua Email Resend & Siết chặt OAuth Google/GitHub):**
  - **Database:** Thêm bảng `password_reset_tokens` (chỉ lưu SHA-256 `tokenHash`, hạn 15 phút, dùng 1 lần) lên Neon PostgreSQL.
  - **Backend API & Email Service:** Tích hợp **Resend REST API** (`src/utils/email.ts`, có template HTML Obsidian Aurora chống XSS), thêm `POST /api/auth/forgot-password` (chống User Enumeration, bảo vệ tài khoản Demo) & `POST /api/auth/reset-password` (đổi mật khẩu + thu hồi toàn bộ `refresh_tokens` cũ), siết chặt Google/GitHub OAuth bằng `crypto.timingSafeEqual` cho CSRF `state` và kiểm tra `email_verified` của Google.
  - **Frontend UI:** Trang `/forgot-password`, trang `/reset-password` (thanh đo độ mạnh mật khẩu 4 nấc realtime + kiểm tra khớp), link **Quên mật khẩu?** & thông báo đổi mật khẩu thành công trên `/login`.
- **v2.6.0 — Đăng ký & Đăng nhập Mạng xã hội Đa nền tảng (Google, Facebook, Discord, GitHub):**
  - **Database:** Thêm bảng `oauth_accounts` (`OAuthAccount`, unique `(provider, providerAccountId)`) lên Neon PostgreSQL để liên kết nhiều mạng xã hội và hỗ trợ cả tài khoản Facebook đăng ký bằng số điện thoại (không lộ email).
  - **Backend OAuth Service (`src/modules/auth/oauth.service.ts`):** Hợp nhất & mở rộng OAuth 2.0 cho **4 nhà cung cấp** (**Google, Facebook Graph API v21.0 + HMAC `appsecret_proof`, Discord `verified` email, GitHub `verified` email**), chống CSRF bằng `crypto.timingSafeEqual`, chống open-redirect bằng whitelist `intent` (`login`/`register`), xử lý hủy quyền `access_denied`, thêm `GET /api/auth/oauth/accounts`.
  - **Frontend UI (`SocialAuthButtons.tsx`):** Bổ sung cụm 4 nút **Google, Facebook, Discord, GitHub** với logo chuẩn 4 màu/thương hiệu lên cả `/register` và `/login`; bổ sung mục **Tài khoản mạng xã hội đã liên kết** trong `/account`; cập nhật hướng dẫn cấu hình Callback URL trong `backend/docs/deployment.md`.

---

## 7. Bài học Kinh nghiệm & Các Lỗi Đã Khắc phục (Lessons Learned)

> Đọc mục này trước khi sửa code tương tự để không bao giờ lặp lại lỗi cũ.

1. **Render Build với `NODE_ENV=production`:** `npm ci` bỏ qua `devDependencies` khiến `tsc` lỗi thiếu `@types/node`, `@types/jsonwebtoken`, `typescript`, `prisma`. **Giải pháp:** Giữ các package cần cho build trong `dependencies` của `backend/package.json`.
2. **Next.js App Router nhảy xuống cuối trang:** `html { scroll-behavior: smooth; }` xung đột với scroll restoration của Next.js + sticky `Navbar`. **Giải pháp:** Không đặt `scroll-behavior: smooth` toàn cục trên `html`, dùng `ScrollToTop.tsx` trong `layout.tsx` và reset scroll khi đổi tập.
3. **CORS Origin không hợp lệ trả HTTP 500:** Trong `@fastify/cors`, gọi `cb(new Error(...), false)` sẽ biến thành lỗi 500. **Giải pháp:** Luôn gọi `cb(null, false)` để trình duyệt tự từ chối đúng chuẩn CORS.
4. **Hover Overlay chặn click trên `MovieCard`:** Wrapper của overlay phải luôn giữ `pointer-events-none`, chỉ bật `group-hover:pointer-events-auto` trên các nút bấm bên trong.
5. **Tránh chạy `next build` song song `next dev`:** Gây hỏng thư mục `.next/` với lỗi `__webpack_modules__[moduleId] is not a function`. Nếu gặp, dừng `next dev`, xóa `.next/` rồi chạy lại.
6. **Playwright E2E bị flaky do click trước hydration:** Tránh dùng `waitUntil: 'domcontentloaded'` cho các trang cần React hydration; luôn scope locator của Command Search vào trong `[role="dialog"]`.
7. **Service Worker không được chặn `/api/*`:** Chỉ fallback `offline.html` khi `request.mode === 'navigate'` và luôn bỏ qua mọi request `/api/*` để tránh cache nhầm dữ liệu xác thực/động.
8. **Chống `NaN:NaN` trong `formatDuration`:** Luôn kiểm tra `!Number.isFinite(totalSeconds) || totalSeconds <= 0` trước khi format thời lượng.

---

## 8. Lộ trình Phát triển Tiếp theo (Roadmap)

### Đợt 2 (Phần còn lại — Social & Auth Production)
- [x] **OAuth thật (Google / GitHub):** Đã hoàn thiện full flow OAuth 2.0 + `timingSafeEqual` CSRF state + kiểm tra `email_verified` (`v2.5.0`, chỉ cần dán `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` trên Vercel Backend để kích hoạt).
- [x] **Quên mật khẩu & Xác thực Email (Resend):** Bảng `password_reset_tokens` (SHA-256 hash 15 phút), `/forgot-password`, `/reset-password` & Resend REST API (`v2.5.0`, chỉ cần dán `RESEND_API_KEY` để gửi email thật).
- [x] **Phân trang Bình luận & Kiểm duyệt Admin:** Pagination + Sort cho `reviews`, tab Kiểm duyệt ẩn/hiện/xóa bình luận vi phạm trong `/admin` (`v2.3.0`).
- [x] Cập nhật `backend/docs/project-structure.md` lên đồng bộ `v2.5.0` và dọn sạch code rác toàn dự án (`ponytail` + `react-best-practices`).

### Đợt 3 (Scale & Trải nghiệm Nâng cao)
- [x] **Watch Party (Xem chung Realtime):** Phòng xem chung đồng bộ play/pause/seek/đổi tập + chat & biểu cảm realtime (`/party`, `/party/[code]`, kiến trúc DB-backed tương thích Vercel Serverless, `v2.4.0`).
- [x] **Stream Health Checker (Admin):** Kiểm tra link `.m3u8`/MP4/YouTube sống/chết có chống SSRF ngay trong `/admin` (`v2.3.0`).
- [x] **Observability (Sentry) & Cron tự động:** Đã hoàn thiện bảng `system_logs`, Sentry Envelope HTTP forwarder (khi có `SENTRY_DSN`), Vercel Cron `0 3 * * *` tại `GET /api/cron/stream-health` (`Bearer CRON_SECRET` hoặc Admin), và tab **Giám sát & Cron** trong `/admin` (`v2.7.0`).
- [x] **Loại bỏ Cold-Start Backend:** Đã chuyển Backend chính thức sang **Vercel Serverless** (`https://cineflow-backend-smoky.vercel.app`), không còn trễ 50s như Render Free tier.

---

## 9. Nhật ký Cập nhật Ngữ cảnh (Living Context Log)

> **Hướng dẫn:** Mỗi khi có cột mốc, thay đổi cấu hình, quyết định thiết kế hoặc bài học mới, thêm 1 mục mới nhất lên đầu danh sách bên dưới theo mẫu `[YYYY-MM-DD] — Tiêu đề`.

- **[2026-12-27] — Kiểm thử Toàn diện theo từng Tính năng & Nút bấm (`/goal` — 12 bộ E2E độc lập, 112/112 PASS):**
  - Rà soát & sửa 5 lỗi thực tế ở Frontend: sửa vòng lặp teardown `setInterval` polling trên Watch Party (`party/[code]`), bổ sung `try/catch` + toast báo lỗi cho thao tác xóa ở Watchlist/History/Playlists/Account/Reviews, bổ sung hộp thoại xác nhận `ConfirmDialog` trước khi xóa Bộ sưu tập, thêm `aria-label` + `type="button"` cho nút icon và hỗ trợ focus bàn phím (`group-focus-within`) trên `MovieCard`.
  - Tách thay thế file E2E đơn lẻ thành **12 bộ kiểm thử Playwright E2E độc lập (`01` → `12`, 22 kịch bản)** bao phủ 100% trang, nút bấm, modal, bộ lọc, AI Chat, Social Reviews, Watch Party, OAuth ẩn tự động và cả 4 tab Quản trị (gồm bấm thật nút **Chạy Cron Quét Ngay**).

- **[2026-12-27] — Phát hành `v3.0.0` (Tính năng v3 #1: Bình luận Tương tác — Thích Hữu ích & Trả lời Lồng nhau):**
  - **Database:** Thêm 2 bảng `review_likes` (`ReviewLike`, unique `(reviewId, userId)`) và `review_replies` (`ReviewReply`) lên Neon PostgreSQL.
  - **Backend API (`reviews.routes.ts`):** Thêm sắp xếp `sort=helpful` (theo lượt thích nhiều nhất), `POST /api/reviews/:reviewId/like` (toggle + rate-limit), `POST /api/reviews/:reviewId/replies` (2–500 ký tự + rate-limit), `DELETE /api/reviews/replies/:replyId` (chống IDOR: chỉ chủ phản hồi hoặc ADMIN).
  - **Frontend UI (`MovieReviews.tsx`):** Thêm tab lọc **Hữu ích nhất**, nút **Hữu ích (N)** có hiệu ứng sáng khi đã thích, luồng **Trả lời lồng nhau** có thanh nhập inline và nút xóa cho chủ sở hữu/ADMIN.
  - Thêm `backend/tests/reviews-social.test.ts` (2 tests) & kịch bản E2E thứ 16 (Like + Reply + Cleanup thật trên Production) — tổng **106/106 PASS**.

- **[2026-12-27] — Phát hành `v2.7.0` (Giám sát Hệ thống & Sentry, Cron Quét Stream Tự động, Gợi ý "Dành riêng cho bạn" & Thống kê Điện ảnh):**
  - **Observability & Cron:** Thêm bảng `system_logs` lên Neon DB, viết `backend/src/utils/observability.ts` (hỗ trợ đẩy lỗi 5xx sang Sentry Envelope khi có `SENTRY_DSN`, xác thực `CRON_SECRET` bằng `timingSafeEqual`), cấu hình Vercel Cron hàng ngày (`0 3 * * *`) cho `GET /api/cron/stream-health`, thêm `GET /api/observability/summary` & `DELETE /api/observability/logs` và tab **Giám sát & Cron** trong `/admin`.
  - **Cá nhân hóa & Thống kê:** Thêm thuật toán gợi ý phim theo gu xem (`backend/src/modules/movies/recommendations.ts`, `GET /api/movies/recommendations`) hiển thị hàng **"Dành riêng cho bạn"** trên Trang chủ, và `GET /api/auth/stats` hiển thị 4 thẻ **Thống kê Điện ảnh Cá nhân** trên `/account`.
  - **UI OAuth sạch cho người dùng cuối (`a23eb55`):** Tự động ẩn các nút mạng xã hội chưa gắn key trên `/register`, `/login`, `/account` (chỉ hiện các phương thức hoạt động thật).
  - Thêm `backend/tests/observability-recommendations.test.ts` (5 tests) — tổng kiểm thử đạt **103/103 PASS** (68 Backend + 20 Frontend + 15 Live E2E).

- **[2026-12-21] — Phát hành `v2.6.0` (Đăng ký & Đăng nhập Mạng xã hội: Google, Facebook, Discord, GitHub):**
  - Thêm model `OAuthAccount` (`oauth_accounts`) trên Neon DB, tách dịch vụ `backend/src/modules/auth/oauth.service.ts` hỗ trợ chuẩn OAuth 2.0 cho **Google, Facebook (v21.0 + `appsecret_proof`), Discord, GitHub**, thêm `GET /api/auth/oauth/accounts`.
  - Tạo component dùng chung `SocialAuthButtons.tsx` hiển thị cả 4 nhà cung cấp trên `/register`, `/login` và hiển thị trạng thái liên kết trên `/account`.
  - **GitHub OAuth Live:** Đã tạo GitHub OAuth App (`CineFlow`), gắn `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET` (Secret) trên `trong-hoas-projects/cineflow-backend` và xác minh live `GET /api/auth/providers` (`github: true`) + `302` redirect kèm `cf_oauth_state` HttpOnly/Secure/SameSite=Lax.
  - Thêm `backend/tests/oauth.test.ts` (6 tests), `frontend/tests/oauth-ui.test.ts` (2 tests) và mở rộng Playwright E2E — tổng kiểm thử đạt **97/97 PASS** (63 Backend + 19 Frontend + 15 Live E2E).

- **[2026-12-21] — Tổng rà soát & Dọn dẹp Code rác (`ponytail` + `vercel/react-best-practices` + `verification-before-completion`):**
  - Loại bỏ 3 lời gọi SSR/Client chết (TMDB discover, TMDB status, Archive home-rows không render) trên Trang chủ & Trang Khám phá; thay bằng SSR song song `GET /api/movies/trending?limit=10` (loại bỏ waterfall Top 10 Trending).
  - Xóa component chết `TmdbMovieCard` (54 dòng), 6 file SVG Blender không còn tham chiếu trong `public/images/`, gỡ tracking file rác `test-results/.last-run.json` và thêm `test-results/`, `playwright-report/` vào `.gitignore`.
  - Áp dụng `bundle-dynamic-imports` (`next/dynamic`) cho `QuickPreviewModal` trong `HomeClient` & `ExploreClient`; bỏ subscription `useAuth()` dư thừa trong `ExploreClient`; sửa `<link rel="preconnect">` sang `i.ytimg.com` và footer lên `v2.5`.
  - Bật cứng `"noUnusedLocals": true` và `"noUnusedParameters": true` ở cả `backend/tsconfig.json` & `frontend/tsconfig.json` để chặn code rác quay lại từ vòng biên dịch.
  - Cập nhật đồng bộ `backend/.env.example` và `backend/docs/project-structure.md` lên `v2.5.0`.

- **[2026-12-21] — Phát hành `v2.5.0` (Khôi phục mật khẩu qua Email Resend & Siết chặt bảo mật OAuth 2.0):**
  - Thêm bảng `password_reset_tokens` trên Neon DB, tích hợp Resend HTTP API (`src/utils/email.ts`) và các route `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` (anti-enumeration, thu hồi toàn bộ phiên cũ khi đổi mật khẩu).
  - Siết chặt Google & GitHub OAuth bằng `crypto.timingSafeEqual` cho CSRF `state` và bắt buộc `email_verified !== false` trên Google.
  - Xây dựng giao diện `/forgot-password`, `/reset-password` (đo độ mạnh mật khẩu 4 nấc) và link trên `/login`.
  - Tổng test đạt **89/89** (57 Backend + 17 Frontend + 15 Live Playwright E2E).

- **[2026-12-20] — Phát hành `v2.4.0` (Watch Party — Xem chung Realtime):**
  - Thiết kế kiến trúc **Watch Party Serverless-Safe** (Neon DB + bù trễ `effectivePlaybackTime` + incremental polling `?after=ISO` tạm dừng khi ẩn tab) để chạy ổn định 100% trên Backend `vercel-serverless` mà không cần bên thứ 3.
  - Thêm bảng `watch_party_rooms` & `watch_party_messages` trên Neon, module `/api/watch-party` với kiểm soát Host-only chống IDOR và rate-limit.
  - Xây dựng `/party`, `/party/[code]`, `PartyPlayer` (HLS/MP4/YouTube), gắn lối vào trên Navbar và nút 1 chạm **Xem chung** trên trang chi tiết phim.
  - Tổng test tăng lên **83/83** (52 Backend + 17 Frontend + 14 Playwright E2E).

- **[2026-12-20] — Phát hành `v2.3.0` (Phân trang Bình luận, Kiểm duyệt Admin & Sức khỏe Luồng phát):**
  - Đã cập nhật Prisma schema (`Review.isHidden`, `moderationNote`, `moderatedAt`) và đẩy thẳng lên Neon PostgreSQL.
  - Hoàn thiện API phân trang + sắp xếp bình luận (`newest|highest|lowest`), Admin Moderation (`GET /api/reviews/admin/list`, `PATCH /api/reviews/admin/:reviewId/moderate`) và Stream Health Checker có chống OWASP SSRF (`POST /api/movies/:id/check-stream`, `POST /api/movies/admin/check-streams`).
  - Nâng cấp `/admin` thành 3 tab sạch đẹp: **Kho phim & Phân tích**, **Kiểm duyệt Bình luận**, **Sức khỏe Luồng phát**; nâng cấp `MovieReviews` với Sort + Load More.
  - Backend tăng lên **48/48 tests PASS** (thêm `stream-health.test.ts` và `reviews-moderation.test.ts`), Frontend **17/17 tests PASS** + `next build` xanh 14/14 routes.

- **[2026-12-16] — Khởi tạo Bộ nhớ Dự án (`PROJECT_MEMORY.md`):**
  - Tổng hợp toàn bộ ngữ cảnh từ `v1.0.0` đến `v2.2.0` (68/68 tests pass, live trên Vercel + Render + Neon).
  - Thiết lập quy tắc: mọi kiến thức, quyết định, thay đổi quan trọng về sau sẽ được ghi nối tiếp vào file này và đồng bộ sang `backend/docs/project-memory.md`.
