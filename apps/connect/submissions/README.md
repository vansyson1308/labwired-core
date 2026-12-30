# Hồ sơ nộp, CONNECT-04

Mọi thứ ở đây là **bản nháp**. Chưa nộp, chưa gửi, chưa liên hệ ai, chưa tạo tài khoản hay kho nào. Đọc các trang chính thức ngày 2026-12-30.

| Kênh | Trạng thái | Thư mục |
|---|---|---|
| Claude Code và Cowork, dạng plugin | DRAFT, PORTAL_VALIDATION_NOT_RUN | `claude/` |
| Antigravity, dạng plugin | DRAFT; lệnh `agy` kiểm và cài được, ứng dụng NOT_RUN | `antigravity/` |
| ChatGPT và Codex | ELIGIBILITY_BLOCKED | `openai/` |
| Phần dùng chung | DRAFT | `shared/` |

Bắt đầu từ [việc của chủ dự án](shared/owner-actions.vi.md). Thư mục plugin sinh ra bằng `node apps/connect/plugins/dung.mjs --out THƯ_MỤC`; bản để nộp thêm `--cong-khai` và bị từ chối khi `shared/owner-values.json` còn ô trống.

`shared/test-cases.en.md` và `shared/permissions.en.md` sinh từ dữ liệu, đừng sửa tay: `node apps/connect/submissions/dung.mjs --cong-cu tools.json --ghi`.
