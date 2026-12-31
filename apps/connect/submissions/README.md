# Hồ sơ nộp, CONNECT-05

Mọi thứ ở đây là **bản nháp**. Chưa nộp, chưa gửi, chưa liên hệ ai, chưa tạo tài khoản hay kho nào. Đọc lại các trang chính thức ngày 2026-12-31.

Tên người, email và câu trả lời về độ tuổi nằm trong **tệp riêng ngoài git**, và đi vào `CONNECT-05-Owner-Private.zip`. Trong git chỉ có khuôn. Trước khi đưa gì ra ngoài, chạy `node apps/connect/phat-hanh/khong-lo.mjs --chu TỆP_RIÊNG --git . THƯ_MỤC_HOẶC_ZIP`.

| Kênh | Trạng thái | Thư mục |
|---|---|---|
| Claude Code và Cowork, dạng plugin | DRAFT, PORTAL_VALIDATION_NOT_RUN | `claude/` |
| Antigravity, dạng plugin | DRAFT; lệnh `agy` kiểm và cài được, ứng dụng NOT_RUN | `antigravity/` |
| ChatGPT và Codex | ELIGIBILITY_BLOCKED | `openai/` |
| Phần dùng chung | DRAFT | `shared/` |
| Khuôn trang hỗ trợ, có nút email và nút chép địa chỉ | Dựng từ tệp riêng, chờ địa chỉ HTTPS | `ho-tro/` |

Bắt đầu từ [việc của chủ dự án](shared/owner-actions.vi.md). Thư mục plugin sinh ra bằng `node apps/connect/plugins/dung.mjs --out THƯ_MỤC`; bản để nộp thêm `--cong-khai` và bị từ chối khi `shared/owner-values.json` còn ô trống.

`shared/test-cases.en.md` và `shared/permissions.en.md` sinh từ dữ liệu, đừng sửa tay: `node apps/connect/submissions/dung.mjs --cong-cu tools.json --ghi`.
