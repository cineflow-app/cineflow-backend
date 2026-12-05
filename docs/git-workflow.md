# Quy tắc Git Submodules & Commit (Conventional Commits)

## 1. Quy tắc tách Commit theo Repo con
Mọi thay đổi **phải được chia commit riêng theo từng repo**:
1. Thay đổi Frontend → commit & `git push` trong `frontend/` (`cineflow-frontend-`).
2. Thay đổi Backend → commit & `git push` trong `backend/` (`cineflow-backend`).
3. Cuối cùng, quay về repo tổng `cineflow-app` → tạo 1 commit riêng cập nhật con trỏ submodule (`frontend` / `backend`) hoặc tài liệu/Docker.

## 2. Cấu trúc Commit chuẩn (Tiêu đề + Nội dung chi tiết)

```text
<type>(<scope>): <tiêu đề ngắn gọn mô tả mục tiêu chính>

- Chi tiết thay đổi 1 (file/module nào, thay đổi gì)
- Chi tiết thay đổi 2 (lý do hoặc kết quả kiểm thử)
```

### Các `type` tiêu chí sử dụng:
- `feat`: Thêm tính năng mới (vd: `feat(player): add keyboard shortcuts for HLS video player`)
- `fix`: Sửa lỗi (vd: `fix(cors): return false instead of throwing 500 on disallowed origin`)
- `refactor`: Tối ưu/tái cấu trúc code không đổi hành vi
- `test`: Bổ sung hoặc cập nhật bài kiểm thử
- `docs`: Cập nhật tài liệu (`README.md`, `docs/*`)
- `chore`: Cập nhật cấu hình, thư viện, CI, hoặc con trỏ Git Submodule
- `security`: Tăng cường bảo mật (headers, rate limit, auth, validation)
