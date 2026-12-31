# Tiến độ CONNECT-05

Ngày 2026-12-31. Nhánh `feature/connect-05-owner-rc` từ `f3dda0be`. **RC_INTERNAL.** Chưa push, chưa PR, chưa chạy CI, chưa gửi gì cho ai.

## Từng kênh

| Kênh | Máy tự kiểm, Linux | Windows | Trợ lý thật | Ký | Hồ sơ | Đã gửi |
|---|---|---|---|---|---|---|
| Plugin Claude | [KET-QUA-05](KET-QUA-05.md) | NOT_RUN ở 05 | NOT_RUN | SIGNING_BLOCKED | DRAFT | Chưa |
| `.mcpb`, Claude Chat | Như trên | NOT_RUN ở 05 | NOT_RUN | SIGNING_BLOCKED | Không nộp danh mục | Không |
| Plugin Antigravity | Như trên | NOT_RUN ở 05 | NOT_RUN | SIGNING_BLOCKED | DRAFT | Chưa |
| Codex, nối thẳng | Như trên | NOT_RUN ở 05 | NOT_RUN | SIGNING_BLOCKED | Không cần | Không |
| Plugin OpenAI | Như trên | NOT_RUN ở 05 | NOT_RUN | SIGNING_BLOCKED | ELIGIBILITY_BLOCKED | Chưa |
| `.exe` tải thẳng | Chỉ đóng gói | NOT_RUN ở 05 | – | SIGNING_BLOCKED | – | Không |
| MSIX qua Store | Chỉ thử một phần | NOT_RUN | – | Store ký | BLOCKED, xem [msix](../msix/README.md) | Không |

Số đo Windows của 04 là của các tệp 04, không chuyển sang 05.

## Chưa chạy

| Bài | Trạng thái | Cần gì |
|---|---|---|
| `Thu-Windows.cmd` trên Windows 11, gồm dựng, tự kiểm và buổi thử. Các bước chuẩn bị đã đi thử trên Linux bằng `e2e-chuan-bi.mjs` | NOT_RUN | Máy của chủ dự án |
| Tệp `.exe`: cài, nâng cấp, gỡ, so bản đã cài | NOT_RUN | Windows |
| `connect-05.yml` | NOT_RUN | Quyền push 05, quyền chạy workflow, và commit CAD `434e8225…` đã ở GitHub |
| Đóng và cài MSIX | NOT_RUN | Windows SDK |
| Hai tài khoản Windows trên một máy | NOT_RUN | Máy của chủ dự án |
| Claude Chat, Cowork, Antigravity, plugin Codex, mỗi thứ một phiên | NOT_RUN | Chủ dự án đăng nhập |
| Kiểm chữ ký thật bằng SignTool | BLOCKED | Chứng thư |
| Trang hỗ trợ và riêng tư qua HTTPS | NOT_RUN | Nơi đặt trang |
| N8 | HISTORICAL / NOT_RETESTED | Dữ liệu ở dự án khác |

## Làm tiếp, theo thứ tự

1. Chủ dự án chạy `Thu-Windows.cmd`, gửi lại ZIP nhật ký nếu muốn.
2. Chủ dự án làm các việc trong `OWNER-REVIEW.vi.md` của gói riêng.
3. Khi có quyền push 05, và agent CAD đã đưa `434e8225…` lên GitHub: chạy `connect-05.yml` với bốn mã đã được agent CAD duyệt.
4. Chọn cách ký theo [KENH-GO-NOGO](KENH-GO-NOGO.md). Có chứng thư thì chạy `ban-phat-hanh.mjs`, đo lại mọi thứ trên tệp đã ký.
5. MSIX: tách thư mục dữ liệu khỏi thư mục chương trình, đặt kho ở nơi không mất khi gỡ.

## Lưu ý cho người làm tiếp

- Đổi mã trong `apps/hardware-demo` hay `apps/machlab` thì phải commit, ghim lại `release.json`, rồi dựng. Bộ cài, plugin và cửa nối lấy từ HEAD.
- Hai phép thử mở `cad3d-mcp` không được chạy cùng lúc trên một máy.
- Chạy trong `unshare -p` thì tiến trình số 1 phải là `bash`. Tiến trình đã thoát vẫn còn dạng zombie: xét cổng mạng và `dang-chay.json`, đừng xét số tiến trình.
- C21 và B04 của agent CAD cần bản cũ có `cad3d-mcp` khác byte: dùng R11.
- Bảng `agent-view` là của agent CAD. Đổi quy tắc thì đổi ở cad3d trước.
- Thông tin riêng của chủ dự án không bao giờ vào git. Chạy `khong-lo.mjs` trước khi giao.
- LightDock lưu mốc được mà không cần người duyệt; chỉ tấm khoan và thiết kế tham số mới đòi. Studio không có công cụ xóa dự án.
- Trước khi mở PR có đích là `main`, đọc phần `fmt-autofix` trong [VE-MAIN](pr/VE-MAIN.md).
