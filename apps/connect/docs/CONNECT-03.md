# CONNECT-03: đưa Studio vào Claude, Antigravity và Codex

Nhánh `feature/connect-03-directory`, tách từ `9cd777cf728e2f63e26b4f1800b09289ab349e66`. **Chưa nộp, chưa đăng ký, chưa có mặt ở danh mục nào.** Mọi biểu mẫu là bản nháp trong [`submissions/`](../submissions/README.md).

## Người dùng đi đường nào

1. Cài Studio một lần bằng một tệp `.exe`, theo tài khoản, không cần quyền quản trị. ZIP cũ giữ cho nội bộ.
2. Chọn **một** đường nối cho mỗi ứng dụng:

| Ứng dụng | Đường nên dùng | Trong danh mục |
|---|---|---|
| Claude Code, Cowork | Plugin | Bản nháp |
| Claude Desktop, tab Chat | Tệp `.mcpb`, cài tay | Không: danh mục đã ngừng nhận `.mcpb`, và tab Chat bỏ qua máy chủ cục bộ trong plugin |
| Codex trong ứng dụng ChatGPT | Nối ngay trong Studio | ELIGIBILITY_BLOCKED |
| Antigravity | Plugin | Bản nháp |

Bật hai đường cùng lúc thì chỉ một bộ công cụ mở ra. Đường kia trả lời `already-connected` hoặc `other-route-open` và nói nên giữ cái nào.

## Các phần

| Phần | Nằm ở |
|---|---|
| Lệnh mở cửa nối `hardware-ai-studio-mcp`, Rust, không thư viện ngoài, không shell, không tải gì | `native/` |
| Ba plugin sinh từ một nguồn, không chứa chương trình nào | `plugins/` |
| Tệp cài `.exe` bọc đúng gói đã kiểm, dùng lại giao dịch và quay lại của bộ cài cũ | `exe/` |
| Trang tải bản thử kín, địa chỉ mang mã bản, kiểm lại mã sau khi đăng | `site/` |
| Buổi kiểm một lần trên Windows, tự xuất kết quả đã lọc | `qa/` |
| Hồ sơ nộp | `submissions/` |

## Bộ thử tự dựng trên Windows

Gói chưa ký không được chia sẻ, nên người kiểm tự dựng bằng một lệnh từ git bundle trong bộ bàn giao: `Dung-tu-nguon.cmd`, rồi `Bat-dau.cmd`. Lệnh dựng lấy bộ dịch đã ghim về thư mục riêng, không cài vào máy.

Kết quả đo ở [KET-QUA-03.md](KET-QUA-03.md). Kết quả của CONNECT-02 ở [KET-QUA.md](KET-QUA.md) thuộc về gói cũ và không chuyển sang gói này.
