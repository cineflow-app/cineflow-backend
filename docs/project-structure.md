# CineFlow v2.1 — Cấu trúc Thư mục & Cây File Hoàn chỉnh

Dự án được tổ chức tại `D:\Projects\cineflow-app\` gồm **2 Git Repository độc lập** trong GitHub Organization `cineflow-app`:
- `backend/` → https://github.com/cineflow-app/cineflow-backend
- `frontend/` → https://github.com/cineflow-app/cineflow-frontend

---

## 1. Cây File Backend (`D:\Projects\cineflow-app\backend\`)

```text
D:\Projects\cineflow-app\backend\
├── .github/
│   └── workflows/
│       └── ci.yml                                       # CI tự động: prisma generate, tsc, build, vitest (36 tests)
├── api/
│   └── index.ts                                         # Entry point cho Vercel Serverless (tùy chọn song song Render)
├── docker/
│   └── docker-compose.yml                               # PostgreSQL 16 container cho môi trường dev local
├── docs/
│   ├── architecture.md                                  # Kiến trúc tổng thể & tài liệu API v2.1
│   ├── deployment.md                                    # Hướng dẫn deploy Neon + Render + Vercel
│   ├── git-workflow.md                                  # Quy ước tách commit & Conventional Commits
│   ├── project-structure.md                             # Tài liệu cấu trúc thư mục & cây file hoàn chỉnh (file này)
│   ├── plans/
│   │   └── 2026-12-15-cineflow-roadmap-plan.md          # Kế hoạch triển khai & mở rộng Đợt 1 → Đợt 3
│   └── specs/
│       └── 2026-12-15-cineflow-design.md                # Bản Đặc tả Thiết kế Hoàn chỉnh v2.1
├── prisma/
│   ├── migrations/
│   │   ├── 20261205083554_init/migration.sql            # Migration khởi tạo 6 bảng lõi PostgreSQL
│   │   ├── 20261205171500_add_episodes_and_reviews/     # Migration bổ sung bảng episodes & reviews
│   │   └── migration_lock.toml                          # Khóa provider postgresql cho Prisma
│   ├── backfill-search.ts                               # Script backfill cột searchText không dấu cho toàn bộ phim
│   ├── cleanup-modern-only.ts                           # Script dọn phim cũ, giữ kho phim hiện đại 100% xem được
│   ├── schema.prisma                                    # Schema 9 bảng PostgreSQL (binaryTargets rhel-openssl-3.0.x)
│   ├── seed-full-movies.ts                              # Seed bộ sưu tập phim lẻ/phim bộ Full HD
│   ├── seed.ts                                          # Seed danh mục thể loại, phim mẫu & tài khoản demo/admin
│   ├── sync-anime.ts                                    # Đồng bộ kho Anime Vietsub vào Neon PostgreSQL
│   └── sync-licensed-movies.ts                          # Đồng bộ phim bản quyền/công khai hợp pháp
├── src/
│   ├── config/
│   │   ├── env.ts                                       # Validate biến môi trường bằng Zod (fail-fast nếu thiếu secret)
│   │   └── prisma.ts                                    # PrismaClient singleton tránh cạn connection pool
│   ├── middlewares/
│   │   └── auth.ts                                      # requireAuth, optionalAuth, requireAdmin (JWT Cookie/Bearer)
│   ├── modules/
│   │   ├── ai/
│   │   │   ├── ai.routes.ts                             # POST /api/ai/chat (rate-limited)
│   │   │   └── ai.service.ts                            # Logic gợi ý phim grounded từ Neon DB (+ optional Gemini)
│   │   ├── auth/
│   │   │   ├── auth.routes.ts                           # Register, Login, Refresh Rotation + Reuse Detection, Logout, Me
│   │   │   └── auth.schema.ts                           # Zod schema chính sách mật khẩu mạnh & chuẩn hóa email
│   │   ├── catalog/
│   │   │   ├── catalog.routes.ts                        # API kho mở rộng Internet Archive & YouTube Anime/Full HD
│   │   │   ├── catalog.schema.ts                        # Zod validation truy vấn catalog
│   │   │   └── catalog.service.ts                       # Tích hợp Archive.org + Curated YouTube Full HD + SWR cache
│   │   ├── history/
│   │   │   └── history.routes.ts                        # GET/PUT/DELETE /api/history & PUT /api/history/episodes/:id
│   │   ├── movies/
│   │   │   ├── movies.routes.ts                         # CRUD phim/tập, tìm tiếng Việt không dấu, trả episodeProgress
│   │   │   └── movies.schema.ts                         # Zod schema phim/tập, chặn URL XSS javascript:/data:
│   │   ├── reviews/
│   │   │   └── reviews.routes.ts                        # GET/POST/DELETE /api/reviews/:movieId (đánh giá & bình luận)
│   │   └── watchlist/
│   │       └── watchlist.routes.ts                      # GET/POST/DELETE /api/watchlist (chống IDOR)
│   ├── utils/
│   │   ├── cache.ts                                     # Hybrid Cache L1 SWR/Singleflight + L2 Upstash Redis REST
│   │   ├── security.ts                                  # Argon2id hash/verify, JWT HS256, SHA-256 token hash, cookies
│   │   └── text.ts                                      # normalizeVietnamese (bỏ dấu, đ->d) & buildMovieSearchText
│   ├── app.ts                                           # Khởi tạo Fastify, Helmet, CORS, Cookie, RateLimit, /api/health
│   └── server.ts                                        # Node HTTP entry point + graceful shutdown SIGINT/SIGTERM
├── tests/
│   ├── ai.test.ts                                       # Test API AI Chat & grounded recommendation
│   ├── cache.test.ts                                    # Test SWR, TTL hết hạn, singleflight & prefix invalidation
│   ├── catalog.test.ts                                  # Test curated YouTube & Archive catalog helpers
│   ├── routes.test.ts                                   # Integration test HTTP (Helmet, CORS, 401, RBAC 403, 400)
│   ├── security.test.ts                                 # Test Argon2id, Access/Refresh JWT & token hashing
│   ├── text.test.ts                                     # Test chuẩn hóa tiếng Việt không dấu & buildMovieSearchText
│   └── validation.test.ts                               # Test Zod Auth/Movie schema & chặn XSS URL
├── .env.example                                         # Mẫu biến môi trường (DATABASE_URL, JWT, Upstash, OAuth...)
├── .gitignore                                           # Chặn tuyệt đối .env, node_modules/, dist/
├── package.json                                         # Dependencies & scripts (dev, build, start, seed, test)
├── README.md                                            # Hướng dẫn cài đặt & chạy Backend
├── tsconfig.json                                        # TypeScript strict config (NodeNext)
└── vercel.json                                          # Cấu hình định tuyến Serverless khi deploy lên Vercel
```

---

## 2. Cây File Frontend (`D:\Projects\cineflow-app\frontend\`)

```text
D:\Projects\cineflow-app\frontend\
├── .github/
│   └── workflows/
│       └── ci.yml                                       # CI tự động: tsc --noEmit, vitest (17 tests), next build
├── .impeccable/
│   └── design.json                                      # Token thiết kế Obsidian Aurora Cinema
├── e2e/
│   └── cineflow.spec.ts                                 # 11 kịch bản Playwright E2E thật trên Chromium (Desktop & Mobile)
├── public/
│   ├── images/
│   │   ├── backdrops/                                   # 4 ảnh nền SVG cục bộ tải tức thì (< 5ms)
│   │   ├── posters/                                     # 4 ảnh poster SVG cục bộ tải tức thì
│   │   ├── brand-icon.svg                               # Logo thương hiệu CineFlow (Navbar & PWA)
│   │   ├── fallback-backdrop.svg                        # Ảnh nền dự phòng (không bao giờ lỗi ảnh vỡ)
│   │   └── fallback-poster.svg                          # Ảnh poster dự phòng cho SmartImage
│   ├── offline.html                                     # Trang dự phòng khi mất mạng (chỉ dùng cho request.mode === 'navigate')
│   └── sw.js                                            # Service Worker PWA (cache ảnh tĩnh, fallback offline.html, bỏ qua /api/)
├── src/
│   ├── app/
│   │   ├── account/page.tsx                             # Quản lý tài khoản & phiên đăng nhập hiện tại
│   │   ├── admin/page.tsx                               # Quản trị kho phim/tập + Admin Analytics Dashboard
│   │   ├── explore/page.tsx                             # Trang Khám phá (Anime Vietsub HD & Kho Phim Full)
│   │   ├── history/page.tsx                             # Lịch sử xem phim kèm thanh tiến độ & xóa lịch sử
│   │   ├── login/page.tsx                               # Đăng nhập Split UI, hiện/ẩn mật khẩu, OAuth, Demo 1 chạm
│   │   ├── movies/[slug]/page.tsx                       # SSR Chi tiết phim + Dynamic OpenGraph/Twitter SEO metadata
│   │   ├── register/page.tsx                            # Đăng ký kèm thanh đo độ mạnh mật khẩu real-time
│   │   ├── watch/
│   │   │   ├── [slug]/page.tsx                          # Xem phim lẻ/phim bộ + đồng bộ EpisodeProgress + Auto Next Ep
│   │   │   ├── archive/[identifier]/page.tsx            # Trang phát trực tiếp phim Public Domain từ Internet Archive
│   │   │   └── youtube/[videoId]/page.tsx               # Trang phát Full HD YouTube (Anime Vietsub / Web Drama)
│   │   ├── watchlist/page.tsx                           # Danh sách phim yêu thích
│   │   ├── globals.css                                  # Design tokens Obsidian Aurora (--cf-*), shimmer, glass-panel
│   │   ├── icon.svg                                     # Favicon ứng dụng
│   │   ├── layout.tsx                                   # RootLayout: Be Vietnam Pro, ScrollToTop, PwaRegistrar, Providers
│   │   ├── loading.tsx                                  # Shimmer skeleton toàn cục khi chuyển route
│   │   ├── manifest.ts                                  # Web App Manifest (/manifest.webmanifest) cho PWA
│   │   └── page.tsx                                     # Trang chủ ISR (Hero Billboard, Tiếp tục xem, Hàng phim)
│   ├── components/
│   │   ├── admin/
│   │   │   └── AdminAnalyticsDashboard.tsx              # Biểu đồ & thống kê kho phim cho trang Quản trị
│   │   ├── ai/
│   │   │   └── AiChatWidget.tsx                         # Nút & hộp chat trợ lý chọn phim CineFlow AI
│   │   ├── auth/
│   │   │   └── AuthShell.tsx                            # Bố cục Split UI chung cho Login & Register
│   │   ├── explore/
│   │   │   └── ExploreClient.tsx                        # Giao diện tab Khám phá Anime Vietsub HD & Archive
│   │   ├── home/
│   │   │   └── HomeClient.tsx                           # Trang chủ tương tác (tìm kiếm, lọc thể loại, sắp xếp, modal)
│   │   ├── layout/
│   │   │   ├── CommandSearch.tsx                        # Modal tìm kiếm nhanh Ctrl+K (Progressive Search không chặn)
│   │   │   ├── Navbar.tsx                               # Thanh điều hướng kính mờ + Mobile Drawer
│   │   │   ├── PwaRegistrar.tsx                         # Đăng ký Service Worker /sw.js ở production
│   │   │   ├── ScrollToTop.tsx                          # Ép cuộn về (0, 0) tức thì mỗi khi đổi route
│   │   │   └── StarfieldBackground.tsx                  # Nền bầu trời đêm lấp lánh (hỗ trợ prefers-reduced-motion)
│   │   ├── movie/
│   │   │   ├── ExternalMovieCards.tsx                   # Thẻ phim cho nguồn Archive & YouTube
│   │   │   ├── HeroBillboard.tsx                        # Banner phim nổi bật trên Trang chủ
│   │   │   ├── InfiniteArchiveFeed.tsx                  # Danh sách tải thêm phim Internet Archive
│   │   │   ├── MovieCard.tsx                            # Thẻ phim (poster SmartImage, điểm ★, nút Play/Preview)
│   │   │   ├── MovieDetailClient.tsx                    # Chi tiết phim, tập phim có thanh tiến độ, trailer modal
│   │   │   ├── MovieReviews.tsx                         # Khu vực chấm điểm sao & bình luận cộng đồng
│   │   │   ├── MovieRow.tsx                             # Thanh trượt ngang các bộ phim có nút điều hướng
│   │   │   ├── QuickPreviewModal.tsx                    # Modal xem nhanh thông tin phim không cần rời trang
│   │   │   ├── RelatedMovies.tsx                        # Hàng phim gợi ý "Có thể bạn cũng thích"
│   │   │   └── VideoPlayer.tsx                          # Trình phát đa nguồn (HLS/MP4/YouTube) + Pro Controls + DB Sync
│   │   └── ui/
│   │       ├── BackToTop.tsx                            # Nút cuộn mượt lên đầu trang
│   │       ├── ConfirmDialog.tsx                        # Hộp thoại xác nhận thao tác xóa
│   │       ├── Skeletons.tsx                            # HeroSkeleton, MovieGridSkeleton, DetailSkeleton, PlayerSkeleton
│   │       ├── SmartImage.tsx                           # Ảnh thông minh: shimmer khi tải + tự fallback khi lỗi
│   │       ├── ToastProvider.tsx                        # Hệ thống thông báo Toast
│   │       └── WakeupBanner.tsx                         # Thông báo nhẹ khi Backend Free Tier đang đánh thức
│   ├── hooks/
│   │   └── useAuth.tsx                                  # AuthContext (login, register, logout, refreshUser)
│   ├── lib/
│   │   ├── admin-analytics.ts                           # Hàm tổng hợp số liệu thống kê kho phim
│   │   ├── api.ts                                       # apiFetch (auto refresh 401), ApiError, formatDuration
│   │   ├── cache.ts                                     # Client-side TTL cache cho chuyển trang tức thì
│   │   ├── server-api.ts                                # Server-side fetch dùng trong SSR/ISR & generateMetadata
│   │   └── youtube.ts                                   # Trích xuất & tạo embed URL YouTube chuẩn
│   └── types/
│       └── index.ts                                     # Định nghĩa toàn bộ TypeScript interfaces dùng chung
├── tests/
│   ├── admin-analytics.test.ts                          # Unit test tính toán thống kê Admin
│   ├── api.test.ts                                      # Unit test formatDuration (NaN/Infinity), ApiError, 401 refresh
│   ├── cache.test.ts                                    # Unit test client cache TTL & prefix clearing
│   └── youtube.test.ts                                  # Unit test parse YouTube URL/ID
├── .env.example                                         # Mẫu biến BACKEND_INTERNAL_URL
├── .gitignore                                           # Chặn .env*, .next/, node_modules/, test-results/
├── DESIGN.md                                            # Tài liệu Design System chi tiết Obsidian Aurora Cinema
├── next.config.ts                                       # Rewrites /api/* -> Backend + Security Headers
├── package.json                                         # Dependencies & scripts (dev, build, typecheck, test, test:e2e)
├── playwright.config.ts                                 # Cấu hình Playwright E2E (target production Vercel)
├── postcss.config.mjs                                   # Cấu hình Tailwind CSS v4 PostCSS
├── README.md                                            # Hướng dẫn chạy & kiểm thử Frontend
├── tsconfig.json                                        # TypeScript strict config + alias @/*
└── vitest.config.ts                                     # Cấu hình Vitest trỏ tới tests/**/*.test.ts
```
