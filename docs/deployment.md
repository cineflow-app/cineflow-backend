# Hướng dẫn Deploy lên Internet để người khác sử dụng

## 1. Database PostgreSQL thật trên Neon (Miễn phí)
1. Đăng nhập [neon.tech](https://neon.tech) và tạo Project mới tên `cineflow`.
2. Copy **Connection String** (dạng `postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require`).

## 2. Deploy Backend lên Render (hoặc Railway)
1. Tạo **Web Service** mới trên [render.com](https://render.com) và kết nối repo GitHub `cineflow-app`.
2. Cấu hình:
   - **Root Directory:** `backend`
   - **Build Command:** `npm ci && npx prisma generate && npx prisma migrate deploy && npm run build`
   - **Start Command:** `npm start`
3. Thêm Environment Variables:
   - `NODE_ENV=production`
   - `PORT=4000`
   - `DATABASE_URL=<Neon connection string>`
   - `JWT_ACCESS_SECRET=<chuỗi ngẫu nhiên >= 32 ký tự>`
   - `JWT_REFRESH_SECRET=<chuỗi ngẫu nhiên khác >= 32 ký tự>`
   - `CORS_ORIGIN=https://<ten-app-cua-ban>.vercel.app`
4. Chạy seed lần đầu từ máy local (hoặc Render Shell) trỏ tới `DATABASE_URL` production để nạp danh mục phim mẫu.

## 3. Deploy Frontend lên Vercel
1. Truy cập [vercel.com](https://vercel.com) -> **Add New Project** -> chọn repo `cineflow-app`.
2. Cấu hình:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Next.js
3. Thêm Environment Variable:
   - `BACKEND_INTERNAL_URL=https://<ten-backend-cua-ban>.onrender.com`
4. Bấm **Deploy**. Vercel sẽ tự cấp HTTPS và proxy toàn bộ `/api/*` về Backend an toàn.

## 4. Kích hoạt Đăng ký & Đăng nhập Mạng xã hội (OAuth 2.0 — Tùy chọn)
Tất cả 4 nhà cung cấp (**Google, Facebook, Discord, GitHub**) đều đã tích hợp sẵn ở Backend & Frontend (`/register`, `/login`, `/account`). Chỉ cần tạo ứng dụng OAuth miễn phí và thêm cặp biến môi trường vào **Backend Environment Variables** (Vercel / Render):

| Nhà cung cấp | Nơi tạo App miễn phí | Authorized Redirect / Callback URL | Biến môi trường Backend |
| :--- | :--- | :--- | :--- |
| **Google** | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → OAuth Client ID (Web) | `https://cineflow-frontend.vercel.app/api/auth/oauth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| **Facebook** | [Meta for Developers](https://developers.facebook.com/apps) → Facebook Login | `https://cineflow-frontend.vercel.app/api/auth/oauth/facebook/callback` | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` |
| **Discord** | [Discord Developer Portal](https://discord.com/developers/applications) → OAuth2 | `https://cineflow-frontend.vercel.app/api/auth/oauth/discord/callback` | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |
| **GitHub** | [GitHub Developer Settings](https://github.com/settings/developers) → OAuth Apps | `https://cineflow-frontend.vercel.app/api/auth/oauth/github/callback` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |

> Sau khi lưu biến môi trường và Redeploy Backend, dấu chấm xanh sẽ tự bật trên các nút mạng xã hội tương ứng ở `/register` & `/login`.
