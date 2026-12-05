# Kiến trúc Hệ thống & Danh sách API

## Kiến trúc tổng thể
- **Frontend (`frontend/`)** dùng Next.js App Router, proxy mọi request `/api/*` sang Backend thông qua `next.config.ts` `rewrites`. Điều này giữ Frontend và Backend chung origin trên trình duyệt, giúp `HttpOnly` cookie hoạt động ổn định trên cả Chrome và Safari/iOS.
- **Backend (`backend/`)** xây dựng trên Fastify + TypeScript theo cấu trúc module (`auth`, `movies`, `history`, `watchlist`), kết nối PostgreSQL qua Prisma ORM.

## Danh sách API Endpoints

### Health
- `GET /api/health` — Kiểm tra trạng thái server & kết nối database.

### Auth (`/api/auth`)
- `POST /api/auth/register` — Đăng ký tài khoản mới (hash mật khẩu bằng Argon2id).
- `POST /api/auth/login` — Đăng nhập, cấp `access_token` + `refresh_token` qua `HttpOnly` cookie.
- `POST /api/auth/refresh` — Xoay vòng Refresh Token (Refresh Token Rotation), tự thu hồi phiên nếu phát hiện token bị dùng lại.
- `POST /api/auth/logout` — Thu hồi Refresh Token hiện tại và xóa cookie.
- `GET /api/auth/me` — Lấy thông tin user đang đăng nhập.

### Movies (`/api/movies`)
- `GET /api/movies` — Danh sách phim (hỗ trợ `?q=`, `?genre=`, `?year=`, `?featured=true`, `?page=`, `?limit=`).
- `GET /api/movies/genres` — Danh sách tất cả thể loại phim.
- `GET /api/movies/:slug` — Chi tiết một bộ phim kèm tiến độ xem (nếu đã đăng nhập).
- `POST /api/movies` *(Admin)* — Thêm phim mới.
- `PATCH /api/movies/:id` *(Admin)* — Cập nhật thông tin phim.
- `DELETE /api/movies/:id` *(Admin)* — Xóa phim.

### Watch History (`/api/history`) — Yêu cầu đăng nhập
- `GET /api/history` — Lấy lịch sử xem của user hiện tại (sắp xếp theo `lastWatchedAt DESC`).
- `PUT /api/history/:movieId` — Lưu/cập nhật tiến độ xem (`progressSeconds`, `durationSeconds`).
- `DELETE /api/history/:movieId` — Xóa một phim khỏi lịch sử xem.
- `DELETE /api/history` — Xóa toàn bộ lịch sử xem của user.

### Watchlist (`/api/watchlist`) — Yêu cầu đăng nhập
- `GET /api/watchlist` — Lấy danh sách phim yêu thích của user hiện tại.
- `POST /api/watchlist/:movieId` — Thêm phim vào danh sách yêu thích.
- `DELETE /api/watchlist/:movieId` — Bỏ phim khỏi danh sách yêu thích.
