# Kênh nào đi được, kênh nào chưa

Ngày đọc tài liệu: 2026-12-31. Mỗi kênh có trạng thái riêng; kênh này GO không kéo kênh khác theo. Chưa kênh nào được phát hành: TRIAL và PUBLIC vẫn đóng, tất cả còn `RC_INTERNAL`.

| Kênh | Quyết định | Vì sao | Điều mở khóa |
|---|---|---|---|
| Anh Sơn tự thử trên Win11, dựng từ nguồn bằng `Thu-Windows.cmd` | **GO** cho nội bộ | Không phát tán `.exe` chưa ký: máy thử tự dựng, tự kiểm. Tệp `.cmd` chưa được chạy trên Windows thật, nên lần đầu có thể lộ lỗi; khi đó nó dừng và giữ nguyên câu báo | Chạy thử |
| `.exe` tải trực tiếp cho người khác | **NO-GO** | Chưa có chứng thư, `SIGNING_BLOCKED`. Microsoft ghi tệp không ký bị SmartScreen chặn mạnh, tệp ký mới vẫn có thể bị cảnh báo cho tới khi đủ danh tiếng | Chứng thư ký mã đứng tên đã xác minh |
| `.exe` qua Microsoft Store | **NO-GO** | Store không ký lại EXE: tệp cài và mọi tệp PE bên trong phải có chữ ký chuỗi về Microsoft Trusted Root Program, tải từ địa chỉ HTTPS theo phiên bản và không đổi sau khi nộp | Chứng thư, chỗ đặt tệp, tài khoản Partner Center |
| MSIX qua Microsoft Store | **NO-GO lúc này**, hướng nên đầu tư tiếp | Store ký lại MSIX miễn phí nên không cần mua chứng thư. Nhưng mã hiện tại chưa chạy được trong gói chỉ đọc, và kho bản vẽ mặc định sẽ **mất khi gỡ**; xem [msix/README.md](../msix/README.md) | Sửa hai chỗ, rồi thử trên Windows 11 thật |
| Claude Desktop, tệp `.mcpb` | **NO-GO** để nộp | Hồ sơ sẵn sàng, chưa có phiên Claude Desktop thật nào, và người dùng cần bộ cài đã phát hành trước | Buổi thử trên Win11, bộ cài công khai |
| Plugin Claude | **NO-GO** để nộp | Như trên | Như trên |
| Antigravity | **NO-GO** để nộp | Như trên | Như trên |
| OpenAI, Codex | **NO-GO**, `ELIGIBILITY_BLOCKED` | Chưa có xác nhận bằng văn bản rằng plugin chạy máy chủ MCP cục bộ đủ điều kiện | Câu trả lời của OpenAI |

## Chọn cách ký cho một cá nhân ở Việt Nam

| Cách | Dùng được không | Ghi chú |
|---|---|---|
| Microsoft Artifact Signing, Public Trust | **Không** | [Trang quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) ghi nhà phát triển cá nhân phải ở Hoa Kỳ hoặc Canada. Việt Nam cũng không có trong danh sách cho tổ chức. Private Trust không bị giới hạn vùng nhưng người dùng thường không tin sẵn |
| Chứng thư OV từ một CA | Có thể, **phải hỏi CA trước** | [Microsoft](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options) ghi có trên toàn cầu, chừng 150–300 USD mỗi năm, khóa phải nằm trong HSM hoặc token. Trang này nói CA xác minh "tổ chức"; CA nào nhận cá nhân tại Việt Nam thì chưa kiểm |
| Chứng thư EV | Không nên | Từ 2024 không còn qua SmartScreen ngay; trả thêm tiền chỉ vì việc đó là phí |
| SignPath Foundation | Có thể nộp đơn | Miễn phí cho dự án nguồn mở đủ điều kiện. Phải xem kho cad3d có đủ điều kiện nguồn mở không; chưa kiểm |
| MSIX qua Store | Có, sau khi sửa mã | Tài khoản cá nhân [không mất phí đăng ký](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account). Microsoft xác minh bằng giấy tờ; việc này chỉ chủ dự án làm được. Trang đó hướng người bán hàng trong khuôn khổ kinh doanh sang tài khoản công ty, nên phải chọn đúng loại ngay từ đầu: không đổi được về sau |
| Tự ký | Không | Chỉ để thử trên máy mình; người dùng công khai bị chặn |

Chưa mua gì, chưa mở tài khoản nào, chưa gửi yêu cầu xác minh nào.

**Đề nghị:** giữ EXE cho đường trực tiếp, đầu tư vòng sau cho MSIX vì đây là đường duy nhất vừa không tốn tiền chứng thư vừa không có cảnh báo SmartScreen. Song song, hỏi một CA về chứng thư OV cho cá nhân tại Việt Nam trước khi trả tiền.
