# Tiến độ CONNECT-06

Nhánh `feature/connect-06-launch`, từ `6725e750` của 05. **RC_INTERNAL.** Chưa ký, chưa nộp, chưa phát hành. Số ca của từng lượt nằm ở `report.json` của bộ bàn giao và ở lượt GitHub Actions, không chép vào đây.

## Từng kênh

| Kênh | Máy tự kiểm | Trợ lý thật | Nộp được chưa |
|---|---|---|---|
| Claude Code, Cowork: plugin | Linux và Windows Server | NOT_RUN | BLOCKED: chưa ký, chưa có địa chỉ tải; phải hỏi người xét về lệnh ngoài plugin |
| Claude Chat: tệp `.mcpb` | Linux và Windows Server | NOT_RUN | Không nộp: danh mục đã thôi nhận `.mcpb` |
| Codex trên máy tính: nối thẳng | Linux và Windows Server | NOT_RUN | Không cần nộp |
| Codex: plugin | Linux và Windows Server | NOT_RUN | ELIGIBILITY_BLOCKED: chỉ đối tác |
| Antigravity: plugin | Linux và Windows Server | NOT_RUN | Có biểu mẫu quan tâm, chưa gửi |
| Tệp `.exe` | Windows Server | NOT_RUN trên Windows 11 | SIGNING_BLOCKED |
| MSIX | Chỉ đóng gói thử trên Windows Server | NOT_RUN | BLOCKED: gỡ sẽ mất bản vẽ, xem [msix](../msix/README.md) |

Điều kiện và link: [YEU-CAU-HIEN-HANH.md](YEU-CAU-HIEN-HANH.md).

## Chưa chạy

| Bài | Trạng thái | Cần gì |
|---|---|---|
| `Thu-Windows.cmd` trên Windows 11 thật, ba lượt trên máy sạch | NOT_RUN | Máy của chủ dự án |
| Năm phiên đăng nhập thật: `a-claude-chat-that`, `a-codex-that`, `a-claude-code-that`, `a-claude-cli-that`, `a-codex-cli-that` | NOT_RUN | Chủ dự án đăng nhập |
| Hai trợ lý thật cùng mở, Cowork, Claude Desktop bản MSIX, hai tài khoản Windows, Antigravity đăng nhập | NOT_RUN | Như trên |
| Chữ ký thật, kiểm bằng SignTool | BLOCKED | Chứng thư |
| Trang hỗ trợ và riêng tư qua HTTPS | NOT_RUN | Nơi đặt trang |
| Bên CAD chạy lại trên cùng tệp | NOT_RUN | Đường chuyển riêng. Không đưa gói chưa ký lên CI công khai để có mức này |
| So với ZIP v5 gốc của bên CAD | UNVERIFIED | ZIP đó. Đang dùng nguồn ghim theo commit: SOURCE_PINNED |
| N8 | HISTORICAL / NOT_RETESTED | Dữ liệu ở dự án khác |

## Làm tiếp

1. Chủ dự án chạy `Thu-Windows.cmd` trên Windows 11 và làm theo [thẻ 10 phút](THE-10-PHUT.md).
2. Bên CAD đọc báo cáo và ghi xác nhận mười phép thay theo [THAY-CONG-A01-A10.md](THAY-CONG-A01-A10.md).
3. Hỏi Certum, rồi chọn cách ký. Tệp đã ký là ứng viên mới, đo lại từ đầu.
4. Vòng sau: thêm vào hai `SKILL.md` câu "chưa xác định bản nào vừa lưu thì để người dùng chọn". Bên CAD đề nghị, không chặn. Đổi câu đó là đổi mã nội dung plugin, nên phải duyệt lại.
