# Hướng dẫn kết nối

Hardware AI Studio gồm Mạch Lab (mô phỏng) và CAD3D (mô hình 3D), chạy trên máy Windows của bạn. Bạn trò chuyện bằng ứng dụng AI đang đăng nhập; ứng dụng đó gọi Studio qua MCP.

## Bạn cần gì

Windows 10 hoặc 11 x64, một trong các ứng dụng Codex, Claude Desktop, Codex CLI, Claude Code CLI đã đăng nhập, và quyền dùng công cụ cục bộ. Không cần khóa API hay quyền quản trị.

## Cài và nối

Mở trang kết nối, chọn ứng dụng, đọc lời nhắc rồi mở hoặc sao chép. Bạn tự bấm Enter và tự duyệt từng yêu cầu.

Có gói cài đã giải nén thì cũng có thể tự làm: bấm đúp `Cai-dat.cmd` và chọn trong menu. Dùng bằng lệnh:

| Việc | Lệnh | Ghi chú |
|---|---|---|
| Cài | `Cai-dat.cmd install` | Chỉ cho tài khoản này. Chạy lại không hỏng gì |
| Nối | `Cai-dat.cmd connect codex` | Hoặc `desktop`, `claude`. In phần xem trước và hỏi trước khi sửa tệp |
| Kiểm | `Cai-dat.cmd verify codex` | Gọi thật hai máy chủ, không tạo dự án |
| Ngắt | `Cai-dat.cmd disconnect codex` | Chỉ gỡ hai mục của Studio |
| Quay lại bản trước | `Cai-dat.cmd rollback` | Đóng ứng dụng AI đang dùng Studio trước |
| Gỡ | `Cai-dat.cmd uninstall` | Giữ bản vẽ |

Codex không cần có lệnh `codex`: bộ cài thêm hai mục vào `config.toml` sau khi cho bạn xem và đồng ý, giữ nguyên chú thích và các mục khác, có bản sao lưu.

Trong Chat của Claude Desktop, cài Studio trước, rồi thêm `Hardware-AI-Studio.mcpb`. Tiện ích này không tải hay cài gì; nó tìm Studio đã cài, so mã băm rồi mới mở. Đã nối bằng hai mục MCP thì tiện ích tự đứng ngoài để không có công cụ trùng.

## Sau khi nối

Thoát hẳn ứng dụng AI rồi mở lại, phiên mới, dán câu “Kiểm tra” trên trang. Nối xong chưa chỉ câu trả lời đó mới cho biết. Khi Studio đang mở, cả `dataFolder` và `workbench.url` trong câu trả lời phải trùng màn Kết nối của Studio.

## Dữ liệu

CAD và mô phỏng chạy trên máy bạn. Lời bạn gõ, ảnh bạn đưa và kết quả công cụ có thể được gửi tới nhà cung cấp AI bạn dùng. Kho bản vẽ ở `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1`.

## Khi bị chặn

Windows, trình duyệt hay cơ quan bạn chặn thì dừng và chép nguyên văn câu báo. Đừng tắt Defender, SmartScreen hoặc chính sách. Bản hiện tại chưa ký số.
