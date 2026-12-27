# CineFlow v3.0 — Cấu trúc Thư mục & Cây File Hoàn chỉnh

Dự án được tổ chức tại `D:\Projects\cineflow-app\` gồm **2 Git Repository độc lập** trong GitHub Organization `cineflow-app`:
- `backend/` → https://github.com/cineflow-app/cineflow-backend
- `frontend/` → https://github.com/cineflow-app/cineflow-frontend
- `PROJECT_MEMORY.md` → Bộ nhớ ngữ cảnh sống (Single Source of Truth) ở thư mục gốc `D:\Projects\cineflow-app\`, đồng bộ tại `backend/docs/project-memory.md`.

---

## 1. Cây File Backend (`D:\Projects\cineflow-app\backend\`)

```text
D:\Projects\cineflow-app\backend\
├── .github/
│   └── workflows/
│       └── ci.yml                                       # CI tự động: prisma generate, tsc (strict + noUnused), build, vitest (70 tests)
├── api/
│   └── index.ts                                         # Entry point Vercel Serverless (Fastify adapter)
├── docker/
│   └── docker-compose.yml                               # PostgreSQL 16 container cho môi trường dev local
├── docs/
│   ├── architecture.md                                  # Kiến trúc tổng thể & tài liệu API
│   ├── deployment.md                                    # Hướng dẫn deploy Neon + Render + Vercel
│   ├── git-workflow.md                                  # Quy ước tách commit & Conventional Commits
│   ├── project-memory.md                                # Bộ nhớ dự án & nhật ký ngữ cảnh (Living Document)
│   ├── project-structure.md                             # Tài liệu cấu trúc thư mục & cây file hoàn chỉnh (file này)
│   ├── plans/
│   │   └── 2026-12-15-cineflow-roadmap-plan.md          # Kế hoạch triển khai & mở rộng Đợt 1 → Đợt 3
│   └── specs/
│       └── 2026-12-15-cineflow-design.md                # Bản Đặc tả Thiết kế Hoàn chỉnh
├── prisma/
│   ├── migrations/
│   │   ├── 20261205083554_init/migration.sql            # Migration khởi tạo bảng lõi PostgreSQL
│   │   ├── 20261205171500_add_episodes_and_reviews/     # Migration bổ sung bảng episodes & reviews
│   │   └── migration_lock.toml                          # Khóa provider postgresql cho Prisma
│   ├── backfill-search.ts                               # Script backfill cột searchText không dấu cho toàn bộ phim
│   ├── cleanup-modern-only.ts                           # Script dọn phim cũ, giữ kho phim hiện đại 100% xem được
│   ├── schema.prisma                                    # Schema 18 bảng PostgreSQL (thêm review_likes, review_replies, binaryTargets rhel-openssl-3.0.x)
│   ├── seed-full-movies.ts                              # Seed bộ sưu tập phim lẻ/phim bộ Full HD
│   ├── seed.ts                                          # Seed danh mục thể loại, phim mẫu & tài khoản demo/admin
│   ├── sync-anime.ts                                    # Đồng bộ kho Anime Vietsub vào Neon PostgreSQL
│   └── sync-licensed-movies.ts                          # Đồng bộ phim bản quyền/công khai hợp pháp
├── src/
│   ├── config/
│   │   ├── env.ts                                       # Validate biến môi trường bằng Zod (JWT, OAuth, Resend, Upstash)
│   │   └── prisma.ts                                    # PrismaClient singleton tránh cạn connection pool
│   ├── middlewares/
│   │   └── auth.ts                                      # requireAuth, optionalAuth, requireAdmin (JWT Cookie/Bearer)
│   ├── modules/
│   │   ├── ai/
│   │   │   ├── ai.routes.ts                             # POST /api/ai/chat (rate-limited)
│   │   │   └── ai.service.ts                            # Logic gợi ý phim grounded từ Neon DB (+ optional Gemini)
│   │   ├── auth/
│   │   │   ├── auth.routes.ts                           # Register, Login, Refresh Rotation, Sessions, OAuth 2.0 (Google/Facebook/Discord/GitHub), Forgot/Reset Password
│   │   │   ├── auth.schema.ts                           # Zod schema chính sách mật khẩu mạnh, email & token khôi phục
│   │   │   └── oauth.service.ts                         # Dịch vụ OAuth 2.0 đa nhà cung cấp (CSRF timingSafeEqual, Facebook appsecret_proof, chống open-redirect)
│   │   ├── catalog/
│   │   │   ├── catalog.routes.ts                        # API kho mở rộng Internet Archive & YouTube Anime/Full HD
│   │   │   ├── catalog.schema.ts                        # Zod validation truy vấn catalog
│   │   │   └── catalog.service.ts                       # Tích hợp Archive.org + Curated YouTube Full HD + SWR cache
│   │   ├── history/
│   │   │   └── history.routes.ts                        # GET/PUT/DELETE /api/history & PUT /api/history/episodes/:id
│   │   ├── movies/
│   │   │   ├── movies.routes.ts                         # CRUD phim/tập, Top 10 Trending, Gợi ý cá nhân hóa (/recommendations), tìm không dấu, Admin Stream Health Checker
│   │   │   ├── movies.schema.ts                         # Zod schema phim/tập, chặn URL XSS javascript:/data:
│   │   │   └── recommendations.ts                       # Thuật toán chấm điểm gợi ý "Dành riêng cho bạn" theo gu thể loại
│   │   ├── observability/
│   │   │   └── observability.routes.ts                  # Vercel Cron /api/cron/stream-health & bảng giám sát /api/observability/summary
│   │   ├── playlists/
│   │   │   ├── playlists.routes.ts                      # CRUD Bộ sưu tập phim cá nhân/công khai + chống IDOR
│   │   │   └── playlists.schema.ts                      # Zod schema bộ sưu tập phim
│   │   ├── reviews/
│   │   │   └── reviews.routes.ts                        # Phân trang/sắp xếp (gồm helpful), Like bình luận, Trả lời lồng nhau & Admin kiểm duyệt
│   │   ├── watch-party/
│   │   │   ├── watch-party.routes.ts                    # Watch Party Serverless-Safe (tạo phòng CF-XXXX, đồng bộ Host-only, chat & biểu cảm)
│   │   │   └── watch-party.schema.ts                    # Zod schema + công thức bù trễ thời gian phát
│   │   └── watchlist/
│   │       └── watchlist.routes.ts                      # GET/POST/DELETE /api/watchlist (chống IDOR)
│   ├── utils/
│   │   ├── cache.ts                                     # Hybrid Cache L1 SWR/Singleflight + L2 Upstash Redis REST
│   │   ├── email.ts                                     # Resend REST API email sender + template HTML Obsidian Aurora chống XSS
│   │   ├── observability.ts                             # Ghi system_logs, Sentry Envelope HTTP forwarder & xác thực CRON_SECRET timingSafeEqual
│   │   ├── security.ts                                  # Argon2id hash/verify, JWT HS256, SHA-256 token hash, cookies
│   │   ├── stream-health.ts                             # Kiểm tra sức khỏe luồng phát (HTTP/HLS/YouTube oEmbed) có chống OWASP SSRF
│   │   └── text.ts                                      # normalizeVietnamese (bỏ dấu, đ->d) & buildMovieSearchText
│   ├── app.ts                                           # Khởi tạo Fastify, Helmet, CORS, Cookie, RateLimit, /api/health (v3.0.0)
│   └── server.ts                                        # Node HTTP entry point + graceful shutdown SIGINT/SIGTERM
├── tests/                                               # 15 test suites — 70/70 Vitest PASS
│   ├── ai.test.ts                                       # Test API AI Chat & grounded recommendation
│   ├── auth-recovery.test.ts                            # Test Forgot/Reset password, Resend email XSS & OAuth CSRF state
│   ├── cache.test.ts                                    # Test SWR, TTL hết hạn, singleflight & prefix invalidation
│   ├── catalog.test.ts                                  # Test curated YouTube & Archive catalog helpers
│   ├── oauth.test.ts                                    # Test OAuth 2.0 Google/Facebook/Discord/GitHub, appsecret_proof & chống open-redirect
│   ├── observability-recommendations.test.ts            # Test Sentry DSN, Cron timingSafeEqual, thuật toán gợi ý & bảo vệ RBAC
│   ├── playlists.test.ts                                # Test Zod schema & bảo vệ 401/400 cho Playlists
│   ├── reviews-moderation.test.ts                       # Test phân trang đánh giá, RBAC Admin kiểm duyệt & Stream Checker
│   ├── reviews-social.test.ts                           # Test bảo vệ 401 & Zod validation cho Like bình luận và Trả lời lồng nhau
│   ├── routes.test.ts                                   # Integration test HTTP (Helmet, CORS, 401, RBAC 403, 400)
│   ├── security.test.ts                                 # Test Argon2id, Access/Refresh JWT & token hashing
│   ├── stream-health.test.ts                            # Test chặn OWASP SSRF, fallback Range GET & bắt lỗi 404/network
│   ├── text.test.ts                                     # Test chuẩn hóa tiếng Việt không dấu & buildMovieSearchText
│   ├── validation.test.ts                               # Test Zod Auth/Movie schema & chặn XSS URL
│   └── watch-party.test.ts                              # Test Watch Party schemas, bù trễ phát & auth guards
├── .env.example                                         # Mẫu biến môi trường (DATABASE_URL, JWT, Upstash, Resend, OAuth)
├── .gitignore                                           # Chặn tuyệt đối .env, node_modules/, dist/
├── package.json                                         # Dependencies & scripts (dev, build, start, seed, test)
├── README.md                                            # Hướng dẫn cài đặt & chạy Backend
├── tsconfig.json                                        # TypeScript strict + noUnusedLocals + noUnusedParameters
└── vercel.json                                          # Cấu hình định tuyến Serverless khi deploy lên Vercel
```

---

## 2. Cây File Frontend (`D:\Projects\cineflow-app\frontend\`)

```text
D:\Projects\cineflow-app\frontend\
├── .github/
│   └── workflows/
│       └── ci.yml                                       # CI tự động: tsc --noEmit (strict + noUnused), vitest (20 tests), next build
├── .impeccable/
│   └── design.json                                      # Token thiết kế Obsidian Aurora Cinema
├── e2e/                                                 # 12 bộ Playwright E2E tách riêng theo từng tính năng & nút bấm
│   ├── helpers.ts                                       # Tiện ích đăng nhập Demo/Admin & gom lỗi JS/5xx
│   ├── 01-navigation-and-layout.spec.ts                 # Navbar, Mobile Drawer, BackToTop, OWASP headers & PWA
│   ├── 02-home-and-filters.spec.ts                      # Hero Carousel, MovieRow arrows, bộ lọc, Đặt lại & QuickPreviewModal
│   ├── 03-command-search.spec.ts                        # Hộp tìm kiếm nhanh Ctrl+K & tìm kiếm tiếng Việt không dấu
│   ├── 04-explore-and-external-watch.spec.ts            # Khám phá 3 tab, sắp xếp, xem YouTube HD & Internet Archive
│   ├── 05-movie-detail-and-watch-player.spec.ts         # Chi tiết phim, ScrollToTop, Yêu thích, Bộ sưu tập, Chia sẻ & Player
│   ├── 06-social-reviews.spec.ts                        # Đánh giá 4 bộ lọc, chấm sao, nút Hữu ích (Like) & Trả lời lồng nhau
│   ├── 07-auth-and-oauth.spec.ts                        # Login, Register (4 nấc mật khẩu), OAuth ẩn tự động & Quên/Đặt lại mật khẩu
│   ├── 08-account-watchlist-history.spec.ts             # Tài khoản, Thống kê Điện ảnh, Yêu thích, Lịch sử xem & Đăng xuất
│   ├── 09-playlists.spec.ts                             # Top 10 Trending, tạo/xem/chia sẻ/xác nhận xóa Bộ sưu tập
│   ├── 10-watch-party.spec.ts                           # Xem chung: mã phòng, tạo phòng, mời bạn, chat, biểu cảm & đóng phòng
│   ├── 11-ai-chat-widget.spec.ts                        # Trợ lý CineFlow AI: mở/đóng, gợi ý nhanh, chat tự do & link xem phim
│   └── 12-admin-dashboard.spec.ts                       # RBAC 401/403 & cả 4 tab Admin (Kho phim, Kiểm duyệt, Stream, Giám sát/Cron)
├── public/
│   ├── images/
│   │   ├── backdrops/sintel.svg                         # Ảnh nền SVG mẫu cục bộ
│   │   ├── posters/sintel.svg                           # Ảnh poster SVG mẫu cục bộ
│   │   ├── brand-icon.svg                               # Logo thương hiệu CineFlow (Navbar & PWA)
│   │   ├── fallback-backdrop.svg                        # Ảnh nền dự phòng (không bao giờ lỗi ảnh vỡ)
│   │   └── fallback-poster.svg                          # Ảnh poster dự phòng cho SmartImage
│   ├── offline.html                                     # Trang dự phòng khi mất mạng (chỉ dùng cho request.mode === 'navigate')
│   └── sw.js                                            # Service Worker PWA v2 (cache ảnh tĩnh, fallback offline.html, bỏ qua /api/)
├── src/
│   ├── app/                                             # 17 routes App Router (Static + Dynamic SSR)
│   │   ├── account/page.tsx                             # Quản lý tài khoản, liên kết mạng xã hội, đổi mật khẩu & thu hồi phiên thiết bị
│   │   ├── admin/page.tsx                               # Quản trị 3 tab: Kho phim & Phân tích | Kiểm duyệt Bình luận | Sức khỏe Luồng phát
│   │   ├── explore/page.tsx                             # Trang Khám phá (Anime Vietsub HD & Kho Phim Full)
│   │   ├── forgot-password/page.tsx                     # Yêu cầu gửi liên kết đặt lại mật khẩu qua Email
│   │   ├── history/page.tsx                             # Lịch sử xem phim kèm thanh tiến độ & xóa lịch sử
│   │   ├── login/page.tsx                               # Đăng nhập Split UI, hiện/ẩn mật khẩu, Quên mật khẩu, OAuth, Demo 1 chạm
│   │   ├── movies/[slug]/page.tsx                       # SSR Chi tiết phim + Dynamic OpenGraph/Twitter SEO metadata
│   │   ├── party/
│   │   │   ├── page.tsx                                 # Sảnh Xem chung (nhập mã CF-XXXX, tạo phòng nhanh, phòng đang LIVE)
│   │   │   └── [code]/page.tsx                          # Phòng Xem chung đồng bộ realtime + Live Chat + Quick Reactions
│   │   ├── playlists/
│   │   │   ├── page.tsx                                 # Sảnh Bộ sưu tập cá nhân & công khai
│   │   │   └── [slug]/page.tsx                          # Chi tiết Bộ sưu tập & quản lý phim bên trong
│   │   ├── register/page.tsx                            # Đăng ký bằng Google/Facebook/Discord/GitHub + email (thanh đo độ mạnh mật khẩu 4 nấc)
│   │   ├── reset-password/page.tsx                      # Đặt lại mật khẩu mới theo token + đo độ mạnh mật khẩu
│   │   ├── watch/
│   │   │   ├── [slug]/page.tsx                          # Xem phim chính (HLS/MP4/YouTube, chuyển tập, tự đồng bộ tiến độ & lượt xem)
│   │   │   ├── archive/[identifier]/page.tsx            # Xem phim công khai Internet Archive đa chất lượng
│   │   │   └── youtube/[videoId]/page.tsx               # Xem Anime Vietsub / Phim Full HD YouTube chính chủ
│   │   ├── watchlist/page.tsx                           # Danh sách phim yêu thích đã lưu
│   │   ├── globals.css                                  # Design tokens Obsidian Aurora Cinema, hiệu ứng starlight, không global smooth scroll
│   │   ├── icon.svg                                     # Favicon thương hiệu
│   │   ├── layout.tsx                                   # RootLayout (Be Vietnam Pro, Providers, Navbar, ScrollToTop, PwaRegistrar, AiChatWidget)
│   │   ├── loading.tsx                                  # Skeleton tải trang toàn cục
│   │   ├── manifest.ts                                  # Web App Manifest PWA (standalone)
│   │   └── page.tsx                                     # SSR Trang chủ (ISR 60s, tải song song Movies + Genres + Top 10 Trending)
│   ├── components/
│   │   ├── admin/
│   │   │   ├── AdminAnalyticsDashboard.tsx              # Biểu đồ SVG phân bố thể loại, năm phát hành & tổng quan kho phim
│   │   │   ├── AdminObservability.tsx                   # Giám sát hệ thống, độ trễ DB, Sentry, chạy Cron quét stream & nhật ký hệ thống
│   │   │   ├── AdminReviewsModeration.tsx               # Kiểm duyệt bình luận (lọc trạng thái, tìm kiếm, ẩn/hiện, xóa có xác nhận)
│   │   │   └── AdminStreamHealth.tsx                    # Quét hàng loạt & quét lẻ sức khỏe luồng phát (HTTP/latency/SSRF badge)
│   │   ├── ai/
│   │   │   └── AiChatWidget.tsx                         # Hộp chat CineFlow AI nổi ở góc dưới phải
│   │   ├── auth/
│   │   │   ├── AuthShell.tsx                            # Bố cục Split UI cho Login / Register / Forgot / Reset Password
│   │   │   └── SocialAuthButtons.tsx                    # Cụm nút OAuth 2.0 (Google, Facebook, Discord, GitHub) dùng chung cho /register, /login, /account
│   │   ├── explore/
│   │   │   └── ExploreClient.tsx                        # Client UI trang Khám phá (lazy-load QuickPreviewModal)
│   │   ├── home/
│   │   │   └── HomeClient.tsx                           # Client UI trang chủ (Hero, Top 10 Trending SSR, lọc nâng cao, lazy-load QuickPreviewModal)
│   │   ├── layout/
│   │   │   ├── CommandSearch.tsx                        # Hộp tìm kiếm toàn cục Ctrl+K (tiếng Việt không dấu, progressive fetch)
│   │   │   ├── Navbar.tsx                               # Thanh điều hướng Desktop & Mobile Drawer (Trang chủ, Khám phá, Bộ sưu tập, Xem chung...)
│   │   │   ├── PwaRegistrar.tsx                         # Đăng ký Service Worker PWA
│   │   │   ├── ScrollToTop.tsx                          # Tự cuộn về đầu trang mỗi khi đổi route
│   │   │   └── StarfieldBackground.tsx                  # Nền trời đêm lấp lánh ánh sao nhẹ mượt
│   │   ├── movie/
│   │   │   ├── ExternalMovieCards.tsx                   # Thẻ ArchiveMovieCard (hover prefetch) & YoutubeMovieCard
│   │   │   ├── HeroBillboard.tsx                        # Banner nổi bật tự xoay vòng trên trang chủ
│   │   │   ├── InfiniteArchiveFeed.tsx                  # Luồng tải vô hạn phim công khai Internet Archive
│   │   │   ├── MovieCard.tsx                            # Thẻ phim chuẩn (pointer-events-none overlay an toàn, badge hạng Top 10)
│   │   │   ├── MovieDetailClient.tsx                    # Chi tiết phim, danh sách tập + tiến độ từng tập, nút Xem chung & Bộ sưu tập
│   │   │   ├── MovieReviews.tsx                         # Đánh giá & Bình luận (sắp xếp Mới nhất/Điểm cao/thấp, Load More, ẩn nhanh Admin)
│   │   │   ├── MovieRow.tsx                             # Hàng phim cuộn ngang có nút điều hướng trái/phải
│   │   │   ├── QuickPreviewModal.tsx                    # Hộp xem nhanh thông tin & trailer (lazy-loaded qua next/dynamic)
│   │   │   ├── RelatedMovies.tsx                        # Gợi ý phim tương tự ("Có thể bạn cũng thích")
│   │   │   ├── SaveToPlaylistModal.tsx                  # Modal thêm/gỡ phim vào các Bộ sưu tập
│   │   │   └── VideoPlayer.tsx                          # Trình phát Pro Cinema (HLS/MP4/YouTube, Theater, SRT/VTT, Speed, Sleep Timer, Bookmarks)
│   │   ├── party/
│   │   │   └── PartyPlayer.tsx                          # Trình phát chuyên dụng Watch Party đồng bộ Host/Guest (HLS/MP4/YouTube)
│   │   └── ui/
│   │       ├── BackToTop.tsx                            # Nút cuộn nhanh lên đầu trang (passive scroll listener)
│   │       ├── ConfirmDialog.tsx                        # Hộp thoại xác nhận thao tác nguy hiểm
│   │       ├── Skeletons.tsx                            # Bộ khung tải Hero/Grid/Detail/Player
│   │       ├── SmartImage.tsx                           # Ảnh thông minh có shimmer loading & fallback dự phòng 0% ảnh vỡ
│   │       ├── ToastProvider.tsx                        # Hệ thống thông báo nổi
│   │       └── WakeupBanner.tsx                         # Thông báo nhẹ khi mạng hoặc API phản hồi chậm (>3.5s)
│   ├── hooks/
│   │   └── useAuth.tsx                                  # AuthProvider quản lý phiên đăng nhập, tự refresh cookie & Demo login
│   ├── lib/
│   │   ├── admin-analytics.ts                           # Hàm tính toán thống kê kho phim thuần (dễ test)
│   │   ├── api.ts                                       # apiFetch tự xoay vòng token 401, formatDuration, extractYoutubeEmbedUrl
│   │   ├── cache.ts                                     # Bộ nhớ đệm TTL phía trình duyệt cho chuyển trang tức thì
│   │   ├── server-api.ts                                # SSR data fetcher song song không waterfall (Movies + Genres + Trending)
│   │   └── youtube.ts                                   # Phân tích YouTube ID, embed URL & thumbnails
│   └── types/
│       └── index.ts                                     # Toàn bộ TypeScript interfaces dùng chung
├── tests/                                               # 5 test suites — 20/20 Vitest PASS
│   ├── admin-analytics.test.ts
│   ├── api.test.ts
│   ├── cache.test.ts
│   ├── oauth-ui.test.ts
│   └── youtube.test.ts
├── .env.example                                         # Mẫu biến môi trường (BACKEND_INTERNAL_URL)
├── .gitignore                                           # Chặn .env*, .next/, test-results/, playwright-report/
├── DESIGN.md                                            # Hệ thống thiết kế Obsidian Aurora Cinema
├── next.config.ts                                       # OWASP Security Headers + proxy /api/* sang Backend
├── package.json
├── playwright.config.ts                                 # Cấu hình Playwright E2E
├── postcss.config.mjs
├── README.md
├── tsconfig.json                                        # TypeScript strict + noUnusedLocals + noUnusedParameters
└── vitest.config.ts
```
