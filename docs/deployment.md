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
