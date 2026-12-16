# CineFlow — Kế hoạch Triển khai & Mở rộng (Roadmap Plan)

**Ngày cập nhật:** 2026-12-15  
**Tham chiếu Đặc tả:** `docs/specs/2026-12-15-cineflow-design.md`

---

## Đợt 1 — Nền tảng & Tốc độ *(Đã hoàn thành & nghiệm thu 64/64 PASS)*
- [x] Tìm kiếm tiếng Việt không dấu (`src/utils/text.ts`, cột indexed `movies.searchText`, backfill 127/127 phim).
- [x] Đồng bộ tiến độ từng tập lên Neon PostgreSQL (`episode_progress`, `PUT /api/history/episodes/:episodeId`, thanh tiến độ tập & nút *"Xem tiếp Tập X"*).
- [x] Nâng cấp Hybrid Cache L1 SWR + L2 Upstash Redis REST (`src/utils/cache.ts`, `/api/health` v2.1.0).
- [x] PWA cài đặt như App (`manifest.ts`, `sw.js`, `offline.html`, `PwaRegistrar.tsx`, Apple Web App meta).
- [x] Sửa lỗi scroll-to-top, click overlay trên `MovieCard`, tìm kiếm tiến bộ `Ctrl+K` và nghiệm thu 11/11 Playwright E2E.

---

## Đợt 2 — Tăng trưởng & Giữ chân người dùng *(Kế hoạch tiếp theo)*
1. **Google & GitHub OAuth thật:** Hoàn thiện callback OAuth + liên kết tài khoản trên `/login` & `/account`.
2. **Quên mật khẩu qua Email (Resend):** Token reset 1 lần có hạn 15 phút lưu SHA-256 hash trong DB + giao diện `/forgot-password` & `/reset-password`.
3. **Top Trending Tuần (dữ liệu thật):** Tính xếp hạng từ `watch_history` 7 ngày gần nhất, cache L2 Upstash Redis 10 phút.
4. **Bộ sưu tập cá nhân (Custom Playlists):** Cho người dùng tạo danh sách phim theo chủ đề & chia sẻ link công khai (`/playlists/[slug]`).
5. **Kiểm duyệt cộng đồng:** Phân trang bình luận, nút báo cáo bình luận xấu & tab quản lý bình luận trong `/admin`.

---

## Đợt 3 — Khác biệt & Scale lớn
1. **Watch Party (Xem phim chung realtime):** Phòng xem chung đồng bộ `play / pause / seek` + chat trực tiếp qua WebSocket / Supabase Realtime.
2. **Observability & Auto Health Checker:** Gắn **Sentry** (FE + BE) bắt lỗi 500 tự động và cron job quét link stream/YouTube hỏng.
3. **Hạ tầng không Cold Start:** Nâng cấp Backend lên Fly.io / Railway / Render Starter kết hợp Upstash Redis cho rate limiting phân tán.
