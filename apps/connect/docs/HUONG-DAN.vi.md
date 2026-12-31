# Hướng dẫn kết nối

Hardware AI Studio gồm Mạch Lab (mô phỏng) và CAD3D (mô hình 3D), chạy trên máy Windows của bạn. Bạn trò chuyện bằng ứng dụng AI đang đăng nhập; ứng dụng đó gọi Studio qua MCP.

## Bạn cần gì

Windows 10 hoặc 11 x64, một trong các ứng dụng Codex (nằm trong ứng dụng ChatGPT cho Windows), Claude Desktop, Codex CLI, Claude Code CLI đã đăng nhập, và quyền dùng công cụ cục bộ. Không cần khóa API hay quyền quản trị.

## Cài và nối

1. Tải bộ cài, so mã SHA-256 với mã được đưa qua một kênh khác, giải nén vào một thư mục mới.
2. Mở `Cai-dat.cmd`, gõ 1 rồi Enter. Cài xong, Studio tự mở trong trình duyệt.
3. Vào màn Kết nối, bấm “Nối Codex” hoặc “Nối Claude Desktop”. Xem đúng hai mục sẽ thêm rồi bấm đồng ý.
4. Thoát hẳn ứng dụng AI rồi mở lại, tạo một cuộc trò chuyện mới.
5. Trong Studio, bấm “Bắt đầu thử”. Bạn chép một câu cho trợ lý và tự bấm gửi; Studio tự đối chiếu kết quả rồi cho xem hai lần đọc 51.

Không cần dòng lệnh, Git, Node hay khóa API. Lần sau mở Studio từ menu Start.

Màn Kết nối có năm mức: Đã cài, Đã cấu hình, Hai máy chủ phản hồi, Đúng kho đã được xác minh, Đã chạy thử. Mỗi mức có bằng chứng riêng. Hai mức cuối chỉ đạt khi chính trợ lý của bạn đã sửa đúng bản nháp thử trong kho này.

Ai quen dòng lệnh thì dùng:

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

## Khi trợ lý mở nhầm kho

Bấm “Trợ lý không thấy bản nháp” ở màn Kết nối và làm theo lời ở đó. Đừng nhờ trợ lý tạo bản vẽ mới. Cùng đường dẫn thư mục vẫn có thể là hai kho khác nhau trên Windows, nên chỉ bản nháp thử mới kết luận được.

## Dữ liệu

CAD và mô phỏng chạy trên máy bạn. Lời bạn gõ, ảnh bạn đưa và kết quả công cụ có thể được gửi tới nhà cung cấp AI bạn dùng. Kho bản vẽ ở `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1`.

## Khi bị chặn

Windows, trình duyệt hay cơ quan bạn chặn thì dừng và chép nguyên văn câu báo. Đừng tắt Defender, SmartScreen hoặc chính sách. Bản hiện tại chưa ký số.
