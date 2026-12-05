# CineFlow Backend API

Backend API cho ứng dụng xem phim **CineFlow**, xây dựng bằng **Fastify 5 + TypeScript + Prisma ORM + PostgreSQL**, tích hợp bảo mật chuẩn **OWASP**.

## Tính năng & Bảo mật chính
- **Auth chuẩn OWASP:** Argon2id password hashing, JWT Access Token (15 phút) + Refresh Token Rotation lưu trong `HttpOnly` Cookie, phát hiện tái sử dụng Refresh Token.
- **Bảo vệ tầng API:** Helmet Security Headers, CORS whitelist, Rate Limiting (chống brute-force đăng nhập), Zod input validation, chống IDOR (`userId` luôn lấy từ JWT), phân quyền `USER` / `ADMIN`.
- **Nghiệp vụ đầy đủ:** Danh mục phim (tìm kiếm, lọc thể loại, phân trang), lưu lịch sử & tiến độ xem từng giây (`watch_history`), danh sách yêu thích (`watchlist`), Admin CRUD phim.

## Chạy Local (Development)

```powershell
# 1. Bật PostgreSQL thật qua Docker (hoặc dùng Neon/Supabase DATABASE_URL trong .env)
docker compose -f docker/docker-compose.yml up -d

# 2. Cài đặt, tạo cấu hình và chạy migration + seed phim mẫu
cp .env.example .env
npm install
npx prisma migrate dev --name init
npm run seed

# 3. Khởi động API server (http://localhost:4000)
npm run dev
```

## Kiểm thử
```powershell
npm run typecheck
npm run build
npm test
```

## Tài liệu chi tiết
- [Kiến trúc & Danh sách API](docs/architecture.md)
- [Hướng dẫn Deploy (Render + Neon + Vercel)](docs/deployment.md)
- [Quy tắc Git & Conventional Commits](docs/git-workflow.md)
