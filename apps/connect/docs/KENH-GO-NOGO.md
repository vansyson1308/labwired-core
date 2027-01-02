# Kênh nào đi được, kênh nào chưa

Ngày đọc tài liệu: 2026-12-31. Mỗi kênh có trạng thái riêng; kênh này GO không kéo kênh khác theo. Chưa kênh nào được phát hành: TRIAL và PUBLIC vẫn đóng, tất cả còn `RC_INTERNAL`.

| Kênh | Quyết định | Vì sao | Điều mở khóa |
|---|---|---|---|
| Chủ dự án tự thử trên Win11, dựng từ nguồn bằng `Thu-Windows.cmd` | **GO** cho nội bộ | Không phát tán `.exe` chưa ký: máy thử tự dựng, tự kiểm. Tệp `.cmd` chưa được chạy trên Windows thật, nên lần đầu có thể lộ lỗi; khi đó nó dừng và giữ nguyên câu báo | Chạy thử |
| `.exe` tải trực tiếp cho người khác | **NO-GO** | Chưa có chứng thư, `SIGNING_BLOCKED`. Microsoft ghi tệp không ký bị SmartScreen chặn mạnh, tệp ký mới vẫn có thể bị cảnh báo cho tới khi đủ danh tiếng | Chứng thư ký mã đứng tên đã xác minh |
| `.exe` qua Microsoft Store | **NO-GO** | Store không ký lại EXE: tệp cài và mọi tệp PE bên trong phải có chữ ký chuỗi về Microsoft Trusted Root Program, tải từ địa chỉ HTTPS theo phiên bản và không đổi sau khi nộp | Chứng thư, chỗ đặt tệp, tài khoản Partner Center |
| MSIX qua Microsoft Store | **NO-GO lúc này**, hướng nên đầu tư tiếp | Store ký lại MSIX miễn phí nên không cần mua chứng thư. Nhưng mã hiện tại chưa chạy được trong gói chỉ đọc, và kho bản vẽ mặc định sẽ **mất khi gỡ**; xem [msix/README.md](../msix/README.md) | Sửa hai chỗ, rồi thử trên Windows 11 thật |
| Claude Desktop, tệp `.mcpb` | **Không nộp** | Danh mục không còn nhận `.mcpb`; người dùng tự cài tệp. Chưa có phiên Claude Desktop thật nào | Buổi thử trên Win11, bộ cài công khai |
| Plugin Claude | **NO-GO** để nộp | Như trên | Như trên |
| Antigravity | **NO-GO** để nộp | Như trên | Như trên |
| OpenAI, Codex | **NO-GO**, `ELIGIBILITY_BLOCKED` | Chưa có xác nhận bằng văn bản rằng plugin chạy máy chủ MCP cục bộ đủ điều kiện | Câu trả lời của OpenAI |

## Chọn cách ký cho một cá nhân ở Việt Nam

Bảng cập nhật, giá và nguồn: [YEU-CAU-HIEN-HANH.md](YEU-CAU-HIEN-HANH.md). Tóm tắt: Artifact Signing không nhận cá nhân ở Việt Nam; Certum Open Source và SSL.com IV có vẻ được nhưng phải hỏi trước; MSIX qua Store không tốn tiền chứng thư nhưng còn bị chặn vì gỡ sẽ mất bản vẽ. Tự ký chỉ để thử trên máy mình. Chưa mua gì, chưa mở tài khoản nào.
